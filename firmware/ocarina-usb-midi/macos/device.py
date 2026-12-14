"""Packaged USB helper. Explicit, release-pinned flash operations require a matching backup."""
import base64
import contextlib
import io
import os
from pathlib import Path
import sys
import tempfile

from release import IMAGES, LOADER, digest, extract_tables, restore
from synth_layout import TARGETS, execute, prefixes, validate_target, use_usb_candidate
from usb_session import claim_as_user

ROOT = Path(getattr(sys, "_MEIPASS", Path(__file__).parent / "build/resources"))


USB_CANDIDATE = getattr(sys, "frozen", False) and (ROOT/"persistent_usb.template").is_file()
if USB_CANDIDATE:
    use_usb_candidate()


def image(kind, tables):
    name = "persistent_usb" if USB_CANDIDATE and kind == "synth_flash" else kind
    return restore(kind, (ROOT / (name + ".template")).read_bytes(), tables)


def run(args):
    if not args:
        raise ValueError("Choose an operation.")
    action = args[0]
    if args == ["self-test"]:
        import flash_usb
        import mac_load_helper
        import mac_run_probe
        from usb.backend import libusb1
        library = ROOT / "libusb-1.0.dylib"
        if not library.is_file() or libusb1.get_backend(find_library=lambda _: str(library)) is None:
            raise RuntimeError("Bundled libusb unavailable.")
        if digest((ROOT / "isd/uc03loader.bin").read_bytes()) != LOADER:
            raise RuntimeError("Unexpected USB helper.")
        return b"ready"
    if action in ("import", "prepare") and len(args) == 2:
        if os.geteuid() == 0:
            raise PermissionError("Open the updater as your normal user.")
        tables = extract_tables(args[1])
        for kind in ("synth_ram", "synth_flash", "flash"):
            image(kind, tables)
        if action == "prepare":
            pair = prefixes(args[1], image("synth_flash", tables))
            for mode, data in pair.items():
                validate_target(mode, data)
            return tables + pair["install"] + pair["restore"]
        return tables
    if action == "export" and len(args) == 2:
        return image("flash", base64.b64decode(args[1], validate=True))
    if action in TARGETS and len(args) == 4 and args[3] == "confirm-permanent":
        payload = base64.b64decode(args[2], validate=True)
        backup_hash, target = payload[:32].hex(), payload[32:]
        validate_target(action, target)
    elif action not in ("backup", "try") or len(args) != (2 if action == "backup" else 3):
        raise ValueError("Unsupported operation.")
    uid = int(args[1])
    if os.geteuid() != 0 or uid <= 0 or os.stat("/dev/console").st_uid != uid:
        raise PermissionError("Allow USB access from the active Mac account.")
    from mac_load_helper import RAMHelperBOT, start_reader, backup_flash
    import mac_run_probe
    RAMHelperBOT.claim_context = staticmethod(lambda: claim_as_user(uid))
    if digest((ROOT / "isd/uc03loader.bin").read_bytes()) != LOADER:
        raise ValueError("The bundled USB helper failed verification.")
    if action == "try":
        data = image("synth_ram", base64.b64decode(args[2], validate=True))
        if mac_run_probe.run_image(ROOT, data):
            raise RuntimeError("MIDI did not appear. Reconnect holding PLAY.")
        return b"ready"
    if action in TARGETS:
        from flash_usb import SynthFlashUSB
        with RAMHelperBOT() as usb:
            start_reader(usb, ROOT)
            return execute(SynthFlashUSB(usb, action, target), action, target, backup_hash)
    with tempfile.TemporaryDirectory() as folder:
        with RAMHelperBOT() as usb:
            start_reader(usb, ROOT)
            backup_flash(usb, Path(folder))
        files = sorted(Path(folder).glob("captures/*pass*.bin"))
        if len(files) != 2:
            raise RuntimeError("Missing backup pass.")
        first = files[0].read_bytes()
        if len(first) != 524288 or first != files[1].read_bytes():
            raise RuntimeError("Backup comparison failed.")
        return first


if __name__ == "__main__":
    try:
        with contextlib.redirect_stdout(io.StringIO()):
            result = run(sys.argv[1:])
        print(base64.b64encode(result).decode("ascii"))
    except Exception as error:
        print("ERROR|" + str(error).splitlines()[0][:180] if str(error) else "ERROR|USB operation failed.")
