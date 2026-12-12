import os
from pathlib import Path
import unittest
import binascii
import struct
import layout
from layout import START, END, SIZE, ORDER, SECTOR, execute, prefixes, digest
from release import stock_package, transform

UPDATER = os.getenv("HORI_UPDATER")


class Memory:
    def __init__(self, data):
        self.data = bytearray(data)
        self.erases = []

    def read(self, pos, size):
        return bytes(self.data[pos:pos+size])

    def erase(self, pos):
        self.erases.append(pos)
        self.data[pos:pos+SECTOR] = bytes([255])*SECTOR

    def program(self, pos, page):
        assert len(page) == 256 and pos % 256 == 0
        self.data[pos:pos+256] = page


@unittest.skipUnless(UPDATER, "Set HORI_UPDATER")
class LayoutTest(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.song = Path("../sdk-midi/build/probe.bin").read_bytes()
        cls.targets = prefixes(UPDATER, cls.song)
        archive, cls.seed = stock_package(UPDATER)
        cls.stock = archive.ljust(SIZE, b"\xff")

    def setUp(self):
        self.io = Memory(self.stock)


    def apply(self, mode):
        return execute(self.io, mode, self.targets[mode], digest(self.io.data))

    def test_roundtrip(self):
        self.apply("install")
        self.assertEqual(self.io.erases, list(ORDER))
        self.assertEqual(self.io.data[:START], self.stock[:START])
        self.assertEqual(self.io.data[END:], self.stock[END:])
        plain = transform(self.io.data[START:layout.APP_END], self.seed)
        self.assertEqual(plain[256:256+len(self.song)], self.song)
        for pos, content in [(0, plain[32:]), (32, plain[256:])]:
            h, d = struct.unpack_from("<HH", plain, pos)
            self.assertEqual(h, binascii.crc_hqx(plain[pos+2:pos+32], 0))
            self.assertEqual(d, binascii.crc_hqx(content, 0))
        self.apply("restore")
        self.assertEqual(self.io.data, self.stock)

    def test_rejections_before_erase(self):
        for offset in (0, 55, START, END):
            self.io.data[offset] ^= 1
            with self.assertRaises(ValueError):
                self.apply("install")
            self.io.data[offset] ^= 1
        with self.assertRaises(ValueError):
            self.apply("restore")
        with self.assertRaises(ValueError):
            execute(self.io, "install", self.targets["install"], "stale")
        with self.assertRaises(ValueError):
            execute(self.io, "install", self.targets["restore"], digest(self.stock))
        self.assertEqual(self.io.erases, [])

    def test_bad_readback_stops_immediately(self):
        self.io.program = lambda *args: None
        with self.assertRaisesRegex(RuntimeError, "readback"):
            self.apply("install")
        self.assertEqual(self.io.erases, [ORDER[0]])
