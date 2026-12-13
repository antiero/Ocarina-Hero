"""Narrow UC03 transport for release-pinned application sectors."""
import binascii
import struct
from uc03 import cdb
from layout import ORDER, SECTOR, SIZE, START, validate_target


class FlashUSB:
    order = ORDER
    check = staticmethod(validate_target)

    def __init__(self, usb, action, target):
        self.check(action, target)
        if not getattr(usb, "helper_ready", False):
            raise RuntimeError("Flash identity not verified.")
        self.usb = usb
        self.target = target
        self.index = 0
        self.next_page = None

    def read(self, offset, length):
        if offset < 0 or length <= 0 or length % 128 or offset + length > SIZE:
            raise ValueError("Read outside flash.")
        return b"".join(self.usb.helper_command(cdb(b"\xfd\x05", pos, 128), size=128)
                        for pos in range(offset, offset+length, 128))

    def erase(self, base):
        if self.next_page is not None or self.index >= len(self.order) or self.order[self.index] != base:
            raise ValueError("Unexpected erase sector.")
        self._send(b"\xfb\x01" + base.to_bytes(4, "big") + b"\xff"*10, None)
        self.next_page = base

    def program(self, pos, page):
        if pos != self.next_page or len(page) != 256 or page != self.target[pos-START:pos-START+256]:
            raise ValueError("Unexpected page.")
        command = bytearray(cdb(b"\xfb\x04", pos, 256))
        command[8] = 0
        command[9:11] = binascii.crc_hqx(page, 0).to_bytes(2, "little")
        self._send(bytes(command), page)
        self.next_page += 256
        if self.next_page % SECTOR == 0:
            self.next_page = None
            self.index += 1

    def _send(self, command, page):
        usb = self.usb
        usb.tag = (usb.tag + 1) & 0xffffffff
        count = 256 if page else 16
        request = struct.pack("<4sIIBBB", b"USBC", usb.tag, count, 0 if page else 128, 0, 16) + command
        if usb.ep_out.write(request, timeout=5000) != 31:
            raise RuntimeError("Incomplete flash command.")
        if page:
            received = usb.ep_out.write(page, timeout=5000)
        else:
            reply = bytes(usb.ep_in.read(16, timeout=10000))
            if reply[:2] != command[:2]:
                raise RuntimeError("Invalid erase response.")
            received = len(reply)
        status = bytes(usb.ep_in.read(13, timeout=10000))
        usb.check_status(status, usb.tag, count, received, True)


class SynthFlashUSB(FlashUSB):
    from synth_layout import ORDER as order, validate_target as _validate
    check = staticmethod(_validate)
