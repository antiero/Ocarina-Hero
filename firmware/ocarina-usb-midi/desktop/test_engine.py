"""Offline tests exercise the storage command path. No live USB device needed."""
import binascii
import os
from pathlib import Path
from tempfile import TemporaryDirectory
import unittest
from unittest.mock import patch

import engine
from release import stock_package


class Disk:
    def __init__(self, source):
        self.data = bytearray(source)
        self.erases = []
        self.pages = 0

    def transfer(self, cmd, size=0, data=None):
        if cmd[0] == 18:
            return bytes(8) + b"UC03    UBOOT1.00       " + bytes(4)
        offset = int.from_bytes(cmd[2:6], "big")
        if cmd[:2] == b"\xfd\x05":
            assert size == 128
            return self.data[offset:offset+size]
        if cmd[:2] == b"\xfb\x01":
            assert offset in (8192, 12288, 16384)
            self.erases.append(offset)
            self.data[offset:offset+4096] = b"\xff"*4096
            return cmd
        if cmd[:2] == b"\xfb\x04":
            assert offset % 256 == 0 and len(data) == 256
            assert binascii.crc_hqx(data,0) == int.from_bytes(cmd[9:11],"little")
            self.data[offset:offset+256] = data
            self.pages += 1
            return b""
        raise AssertionError("Unexpected device command")


@unittest.skipUnless(os.getenv("HORI_UPDATER"), "Provide the official 0.77 updater")
class Offline(unittest.TestCase):
    def setUp(self):
        path = os.environ["HORI_UPDATER"]
        self.ram, self.targets = engine.prepare(path)
        self.stock = stock_package(path)[0].ljust(engine.SIZE,b"\xff")
        self.disk = Disk(self.stock)
        self.reader = engine.Reader(self.disk)
        self.reader.helper_ready = True

    def run_plan(self, mode, expected):
        io = engine.StorageFlash(self.reader,mode,self.targets[mode])
        engine.execute(io,mode,self.targets[mode],engine.digest(expected))

    def test_roundtrip(self):
        self.run_plan("install",self.stock)
        self.assertEqual(self.disk.data,engine.plan(self.stock,"install",self.targets["install"]))
        self.run_plan("restore",self.disk.data)
        self.assertEqual(self.disk.data,self.stock)
        self.assertEqual(self.disk.erases,[12288,16384,8192]*2)
        self.assertEqual(self.disk.pages,96)

    def test_mismatch(self):
        with self.assertRaises(ValueError):
            self.run_plan("install",b"old")
        self.assertFalse(self.disk.erases)

    def test_unidentified_reader_rejects_read(self):
        self.reader.helper_ready = False
        with self.assertRaises(ValueError):
            engine.read(self.reader,0,128)

    def test_bad_identity(self):
        with patch.object(self.disk,"transfer",return_value=bytes(36)):
            with self.assertRaises(ValueError):
                engine.Reader(self.disk)

    def test_invalid_ram_cannot_open_device(self):
        with patch.object(engine,"connect") as connect:
            with self.assertRaises(ValueError):
                engine.try_song(self.ram[:-1])
            connect.assert_not_called()

    def test_disagreeing_reads(self):
        with TemporaryDirectory() as folder, patch.object(engine,"connect"), \
             patch.object(engine,"load_reader"), patch.object(engine,"read",side_effect=[self.stock,b"bad"]):
            with self.assertRaises(ValueError):
                engine.backup(Path(folder),lambda _: None)
            self.assertEqual(list(Path(folder).iterdir()),[])
