"""Exercise the real USB packet builder with a simulated bulk transport."""
import binascii
import os
from pathlib import Path
import struct
import sys
import unittest
from unittest.mock import patch
import layout
from release import stock_package, digest

sys.path.insert(0, str(Path(__file__).resolve().parents[2]/"tools"))
from flash_usb import FlashUSB
from mac_uboot_read import ReadOnlyBOT


class Loopback:
    tag = 0
    helper_ready = True
    check_status = staticmethod(ReadOnlyBOT.check_status)

    def __init__(self, data):
        self.data = bytearray(data)
        self.ep_in = self.ep_out = self
        self.pages = []
        self.sectors = []
        self.queue = []

    def helper_command(self, command, size):
        assert command[:2] == b"\xfd\x05" and size == 128
        pos = int.from_bytes(command[2:6], "big")
        return self.data[pos:pos+size]

    def write(self, data, timeout):
        if len(data) == 31:
            sig, tag, count, flags, lun, length = struct.unpack("<4sIIBBB", data[:15])
            assert (sig, tag, lun, length) == (b"USBC", self.tag, 0, 16)
            self.pos = int.from_bytes(data[17:21], "big")
            if data[15:17] == b"\xfb\x01":
                assert (flags, count) == (128, 16)
                self.sectors.append(self.pos)
                self.data[self.pos:self.pos+4096] = bytes([255])*4096
                self.queue.append(data[15:])
            else:
                assert data[15:17] == b"\xfb\x04" and (flags, count) == (0, 256)
                self.crc = int.from_bytes(data[24:26], "little")
            self.queue.append(struct.pack("<4sIIB", b"USBS", tag, 0, 0))
        else:
            assert len(data) == 256 and self.crc == binascii.crc_hqx(data, 0)
            self.pages.append(self.pos)
            self.data[self.pos:self.pos+256] = data
        return len(data)

    def read(self, size, timeout):
        reply = self.queue.pop(0)
        assert len(reply) == size
        return reply


@unittest.skipUnless(os.getenv("HORI_UPDATER"), "Set HORI_UPDATER")
class TransportTest(unittest.TestCase):
    def test_packets(self):
        path = os.environ["HORI_UPDATER"]
        archive, _ = stock_package(path)
        before = archive.ljust(layout.SIZE, b"\xff")
        usb = Loopback(before)
        targets = layout.prefixes(path, Path("../sdk-midi/build/probe.bin").read_bytes())
        with patch.object(layout, "HEADER", digest(before[:32])):
            for action in ("install", "restore"):
                transport = FlashUSB(usb, action, targets[action])
                for pos in (0, 0x1000, 0x2000, 0x5000):
                    with self.assertRaises(ValueError):
                        transport.erase(pos)
                layout.execute(transport, action, targets[action], digest(usb.data))
        self.assertEqual(usb.data, before)
        self.assertEqual(usb.sectors, list(layout.ORDER)*2)
        self.assertEqual(len(usb.pages), 96)
