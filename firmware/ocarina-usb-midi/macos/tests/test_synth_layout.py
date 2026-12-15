import os
import unittest
from pathlib import Path
from test_transport import Loopback
from flash_usb import SynthFlashUSB
from release import stock_package, digest, transform
import synth_layout as layout
import layout as legacy


@unittest.skipUnless(os.getenv("HORI_UPDATER"), "Set HORI_UPDATER")
class SynthTest(unittest.TestCase):
    def test_upgrade_and_restore(self):
        path = os.environ["HORI_UPDATER"]
        stock, seed = stock_package(path)
        stock = stock.ljust(layout.SIZE, b"\xff")
        image = Path("../sdk-midi/build/synth/probe.bin").read_bytes()
        targets = layout.prefixes(path, image)
        old = legacy.prefixes(path, Path("../sdk-midi/build/probe.bin").read_bytes())
        for before in [stock, legacy.plan(stock, "install", old["install"])]:
            usb = Loopback(before)
            for action, target in targets.items():
                io = SynthFlashUSB(usb, action, target)
                with self.assertRaises(ValueError):
                    layout.execute(io, action, target, "stale")
                for offset in (0, 55, layout.START, 0x5000, layout.END):
                    usb.data[offset] ^= 1
                    with self.assertRaises(ValueError):
                        layout.execute(io, action, target, digest(usb.data))
                    usb.data[offset] ^= 1
                layout.execute(io, action, target, digest(usb.data))
                self.assertEqual(usb.data[layout.END:], before[layout.END:])
                if action == "install":
                    plain = transform(usb.data[layout.START:layout.APP_END], seed)
                    self.assertEqual(plain[256:256+len(image)], image)
            self.assertEqual(usb.data, stock)
            self.assertEqual(usb.sectors, list(layout.ORDER)*2)

    @unittest.skipUnless(os.getenv("OCARINA_PERSISTENT_USB") == "1", "Build the opt-in USB candidate")
    def test_persistent_usb_upgrade(self):
        from unittest.mock import patch
        from release import IMAGES, extract_tables, restore, template
        path = os.environ["HORI_UPDATER"]
        stock, _ = stock_package(path)
        stock = stock.ljust(layout.SIZE, b"\xff")
        old = layout.prefixes(path, Path("../sdk-midi/build/synth/probe.bin").read_bytes())
        previous = layout.plan(stock, "install", old["install"])
        candidate = Path("../sdk-midi/build/persistent-usb/probe.bin").read_bytes()
        with patch.dict(IMAGES), patch.dict(layout.TARGETS):
            layout.use_usb_candidate()
            blank = template("synth_flash", candidate)
            self.assertEqual(restore("synth_flash", blank, extract_tables(path)), candidate)
            targets = layout.prefixes(path, candidate)
            with self.assertRaises(ValueError):
                layout.validate_target("install", old["install"])
            for before in [stock, previous]:
                usb = Loopback(before)
                usb.data[0x36000:0x36004] = b"OHs2"
                tail = bytes(usb.data[layout.END:])
                for action, target in targets.items():
                    io = SynthFlashUSB(usb, action, target)
                    layout.execute(io, action, target, digest(usb.data))
                    self.assertEqual(usb.data[layout.END:], tail)
                self.assertEqual(usb.data[:layout.END], stock[:layout.END])
                self.assertEqual(usb.sectors, list(layout.ORDER)*2)
        self.assertEqual(layout.TARGETS["install"], layout.SYNTH_030)
