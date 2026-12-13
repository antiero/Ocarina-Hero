"""Windows disk class driver access. No physical-drive index guessing."""
import ctypes as c
from ctypes import wintypes as w
from uuid import UUID
from contextlib import contextmanager

cm = c.WinDLL("cfgmgr32", use_last_error=True)
kernel = c.WinDLL("kernel32", use_last_error=True)
disk_guid = c.create_string_buffer(UUID("53f56307-b6bf-11d0-94f2-00a0c91efb8b").bytes_le)
BOOT_ID = "USB\\VID_4C4A&PID_3435\\"
MIDI_ID = "USB\\VID_0F0D&PID_0303\\"
kernel.CreateFileW.restype = w.HANDLE
kernel.CreateFileW.argtypes = (w.LPCWSTR, w.DWORD, w.DWORD, w.LPVOID, w.DWORD, w.DWORD, w.HANDLE)
kernel.DeviceIoControl.argtypes = (w.HANDLE, w.DWORD, w.LPVOID, w.DWORD, w.LPVOID,
                                   w.DWORD, c.POINTER(w.DWORD), w.LPVOID)
kernel.CloseHandle.argtypes = (w.HANDLE,)


def strings(size_fn, list_fn, *args, flags=0):
    for _ in range(3):
        count = w.DWORD()
        if size_fn(c.byref(count), *args, flags):
            break
        buf = c.create_unicode_buffer(max(count.value, 2))
        if not list_fn(*args, buf, len(buf), flags):
            return [s.upper() for s in buf[:].split("\0") if s]
    raise OSError("Unable to enumerate Windows devices.")


def usb_ids():
    return strings(cm.CM_Get_Device_ID_List_SizeW, cm.CM_Get_Device_ID_ListW,
                   "USB", flags=0x101)  # enumerator + present


def parents(path):
    node = w.DWORD()
    instance = path[4:].rsplit("#", 1)[0].replace("#", "\\")
    if cm.CM_Locate_DevNodeW(c.byref(node), instance, 0):
        return
    for _ in range(8):
        parent = w.DWORD()
        if cm.CM_Get_Parent(c.byref(parent), node, 0):
            return
        name = c.create_unicode_buffer(512)
        if cm.CM_Get_Device_IDW(parent, name, len(name), 0):
            return
        yield name.value.upper()
        node = parent


def disks():
    boots = [s for s in usb_ids() if s.startswith(BOOT_ID)]
    if len(boots) != 1:
        return []
    paths = strings(cm.CM_Get_Device_Interface_List_SizeW,
                    cm.CM_Get_Device_Interface_ListW, disk_guid, None)
    return [s for s in paths if s.startswith("\\\\?\\USBSTOR#") and boots[0] in parents(s)]


class Direct(c.Structure):
    _fields_ = [("length", w.WORD), ("status", w.BYTE), ("path", w.BYTE),
                ("target", w.BYTE), ("lun", w.BYTE), ("cdb_length", w.BYTE),
                ("sense_length", w.BYTE), ("direction", w.BYTE), ("size", w.DWORD),
                ("timeout", w.DWORD), ("buffer", w.LPVOID), ("sense_offset", w.DWORD),
                ("command", w.BYTE * 16)]


class Packet(c.Structure):
    _fields_ = [("request", Direct), ("sense", w.BYTE * 64)]


class Disk:
    def __init__(self, handle):
        self.handle = handle
        self.memory = c.create_string_buffer(8192)

    def transfer(self, command, size=0, data=None):
        count = len(data) if data is not None else size
        if not 0 < count <= 512 or len(command) not in (6, 16):
            raise ValueError("Invalid SCSI transfer size.")
        packet = Packet()
        req = packet.request
        req.length = c.sizeof(Direct)
        req.cdb_length = len(command)
        req.sense_length = 64
        req.sense_offset = Packet.sense.offset
        req.direction = int(data is None)
        req.size = count
        req.timeout = 10
        req.buffer = (c.addressof(self.memory) + 4095) & ~4095
        c.memset(req.buffer, 0, count)
        if data is not None:
            c.memmove(req.buffer, bytes(data), count)
        req.command[:len(command)] = command
        returned = w.DWORD()
        if not kernel.DeviceIoControl(self.handle, 0x4D014, c.byref(packet), c.sizeof(packet),
                                      c.byref(packet), c.sizeof(packet), c.byref(returned), None):
            raise c.WinError(c.get_last_error())
        if returned.value < req.length or req.status or req.size != count:
            raise OSError(f"USB command {command[:2].hex()} failed (status {req.status}, {req.size}/{count}).")
        return c.string_at(req.buffer, count) if data is None else b""


@contextmanager
def connect():
    candidates = disks()
    if len(candidates) != 1:
        raise ValueError("Connect exactly one ocarina in update mode.")
    handle = kernel.CreateFileW(candidates[0], 0xC0000000, 3, None, 3, 0, None)
    if handle == w.HANDLE(-1).value:
        raise c.WinError(c.get_last_error())
    try:
        yield Disk(handle)
    finally:
        kernel.CloseHandle(handle)


if __name__ == "__main__":
    print("Update devices:", sum(s.startswith(BOOT_ID) for s in usb_ids()), "disks:", len(disks()))
    if len(disks()) == 1:
        with connect() as device:
            print("Inquiry:", device.transfer(bytes([18,0,0,0,36,0]), 36)[8:32])


def midi_present():
    class Input(c.Structure):
        _fields_ = [("manufacturer", w.WORD), ("product", w.WORD), ("version", w.DWORD),
                    ("name", w.WCHAR * 32), ("support", w.DWORD)]
    winmm = c.WinDLL("winmm")
    caps = Input()
    for i in range(winmm.midiInGetNumDevs()):
        if not winmm.midiInGetDevCapsW(i, c.byref(caps), c.sizeof(caps)):
            if "OCARINA USB-MIDI" in caps.name.upper():
                return True
    return False
