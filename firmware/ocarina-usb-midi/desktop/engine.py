"""Qt-independent operations. Only the packaged release is accepted."""
from contextlib import contextmanager
from pathlib import Path
from uuid import uuid4
import binascii
import os
import sys
import time

HERE = Path(__file__).resolve().parent
ROOT = Path(getattr(sys, "_MEIPASS", HERE / "build"))
if not getattr(sys, "frozen", False):
    sys.path[:0] = [str(HERE.parent / d) for d in ("tools", "macos")]

from uc03 import BASE, ReaderCommands, cdb, decode_mengli, start_reader
from release import LOADER, checked, digest, extract_tables, restore
from layout import PREVIOUS_SONG
USB_PROFILE = ((ROOT / "persistent_usb.template").is_file() if getattr(sys, "frozen", False)
               else os.getenv("OCARINA_PERSISTENT_USB") == "1")
if USB_PROFILE:
    import synth_layout
    synth_layout.use_usb_candidate()
    from synth_layout import SIZE, START, END, execute, plan, prefixes, validate_target
    from flash_usb import SynthFlashUSB as FlashUSB
    RAM_KIND, FLASH_KIND = "synth_ram", "synth_flash"
    ARTIFACTS = ("synth_ram.template", "persistent_usb.template")
else:
    from layout import SIZE, START, END, execute, plan, prefixes, validate_target
    from flash_usb import FlashUSB
    RAM_KIND, FLASH_KIND = "ram", "flash"
    ARTIFACTS = ("ram.template", "flash.template")


def operation(data, targets):
    prefix = data[START:END]
    if prefix == targets["install"]:
        mode = "restore"
    elif USB_PROFILE and digest(prefix) in (synth_layout.SONG_023, synth_layout.SYNTH_030, synth_layout.USB_PREVIOUS, synth_layout.USB_REVISED, synth_layout.USB_RELEASE_040, synth_layout.USB_SPLIT_PREVIEW):
        mode = "install"
    elif not USB_PROFILE and digest(prefix) == PREVIOUS_SONG:
        mode = "restore"
    elif prefix == targets["restore"]:
        mode = "install"
    else:
        raise ValueError("Unsupported application.")
    plan(data, mode, targets[mode])
    return mode


def prepare(path):
    tables = extract_tables(path)
    ram = restore(RAM_KIND, (ROOT/ARTIFACTS[0]).read_bytes(), tables)
    targets = prefixes(path, restore(FLASH_KIND, (ROOT/ARTIFACTS[1]).read_bytes(), tables))
    for mode, target in targets.items():
        validate_target(mode, target)
    return ram, targets


def status():
    if sys.platform == "win32":
        from windows_disk import usb_ids, BOOT_ID, MIDI_ID, midi_present
        ids = usb_ids()
        boot = sum(s.startswith(BOOT_ID) for s in ids)
        midi = midi_present()
        stock = any(s.startswith(MIDI_ID) for s in ids)
    else:
        import usb.core
        ids = [(d.idVendor, d.idProduct) for d in usb.core.find(find_all=True)]
        boot = ids.count((0x4c4a, 0x3435))
        stock = (0x0f0d, 0x0303) in ids
        midi = stock and any(p.read_text().strip() == "Ocarina USB-MIDI"
                            for p in Path("/sys/bus/usb/devices").glob("*/product"))
    if boot:
        return "update" if boot == 1 else "multiple"
    return "midi" if midi else "stock" if stock else "waiting"


class Reader(ReaderCommands):
    def __init__(self, disk):
        self.transfer = disk.transfer
        identity = self.transfer(bytes([18, 0, 0, 0, 36, 0]), 36)
        if identity[8:32] != b"UC03    UBOOT1.00       ":
            raise ValueError("Unexpected bootloader identity.")


@contextmanager
def connect():
    if sys.platform == "win32":
        from windows_disk import connect as open_disk
        with open_disk() as disk:
            yield Reader(disk)
    elif sys.platform.startswith("linux"):
        from mac_load_helper import RAMHelperBOT
        with RAMHelperBOT() as device:
            yield device
    else:
        raise RuntimeError("Use the native Mac installer on macOS.")


def load_reader(device):
    if digest((ROOT / "isd/uc03loader.bin").read_bytes()) != LOADER:
        raise ValueError("Unexpected reader image.")
    start_reader(device, ROOT)


def read(device, pos, length):
    if pos < 0 or length % 128 or pos + length > SIZE:
        raise ValueError("Read outside flash.")
    blocks = []
    for address in range(pos, pos + length, 128):
        block = device.helper_command(cdb(b"\xfd\x05", address, 128), size=128)
        if len(block) != 128:
            raise OSError("Short flash read.")
        blocks.append(block)
    return b"".join(blocks)


def backup(directory, notify=print):
    directory.mkdir(mode=0o700, parents=True, exist_ok=True)
    with connect() as device:
        load_reader(device)
        notify("Reading backup · 1 of 2")
        data = read(device, 0, SIZE)
        notify("Comparing backup · 2 of 2")
        if data != read(device, 0, SIZE) or len(set(data)) < 16 or len(set(data[:512])) < 2:
            raise ValueError("Backup verification failed.")
    path = directory / f"Ocarina-{uuid4()}.bin"
    with path.open("xb") as output:
        output.write(data)
        output.flush()
        os.fsync(output.fileno())
    if path.read_bytes() != data:
        raise OSError("Saved backup differs.")
    return path


def try_song(ram):
    checked(RAM_KIND, ram)
    payload = b"".join(decode_mengli(ram[i:i+512]) for i in range(0, len(ram), 512))
    with connect() as device:
        device.payload = payload
        first = device.helper_command(cdb(b"\xfd\x07", BASE, 64), size=64)
        loader = (ROOT / "isd/uc03loader.bin").read_bytes()
        if digest(loader) != LOADER or first[:10] == decode_mengli(loader[160:672])[:10]:
            raise RuntimeError("Unplug for two seconds, then reconnect holding PLAY.")
        for offset in range(0, len(payload), 512):
            block = payload[offset:offset+512]
            command = bytearray(cdb(b"\xfb\x06", BASE+offset, len(block)))
            command[8] = 0
            command[9:11] = binascii.crc_hqx(block, 0).to_bytes(2, "little")
            device.helper_command(bytes(command), data_out=block)
            if device.helper_command(cdb(b"\xfd\x07", BASE+offset, len(block)), size=len(block)) != block:
                raise ValueError("RAM readback failed. The trial was not started.")
        # USB normally disconnects during launch. Do not report a confirmed boot
        # unless the MIDI interface reappears on this host.
        try:
            device.transfer(cdb(b"\xfb\x08", BASE, 0x81), 16, None)
        except OSError:
            pass
    for _ in range(30):
        time.sleep(.5)
        if status() == "midi":
            return True
    return False


class StorageFlash(FlashUSB):
    def _send(self, command, page):
        reply = self.usb.transfer(command, 0 if page else 16, page)
        if page is None and (len(reply) != 16 or reply[:2] != command[:2]):
            raise RuntimeError("Unexpected sector erase response.")


def write(mode, targets, path, notify):
    target = targets[mode]
    before = path.read_bytes()
    after = plan(before, mode, target)
    notify("Comparing your backup with two fresh reads…")
    with connect() as device:
        load_reader(device)
        class ProgressFlash(StorageFlash):
            def erase(self, base):
                notify("Writing and verifying. Keep USB connected.")
                super().erase(base)
        result = execute(ProgressFlash(device, mode, target), mode, target, digest(before))
    if result != digest(after).encode():
        raise RuntimeError("Flash verification failed.")
    return mode
