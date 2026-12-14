import base64
import os
from pathlib import Path
import subprocess
import tempfile
import unittest

from release import extract_tables, restore, template

UPDATER = os.getenv("HORI_UPDATER")
HELPER = os.getenv("PACKAGED_HELPER")


class ReleaseTests(unittest.TestCase):
    def test_untrusted_updater(self):
        with tempfile.NamedTemporaryFile() as f:
            for size in (1, 7442528):
                f.truncate(size)
                with self.assertRaises(ValueError):
                    extract_tables(f.name)

    @unittest.skipUnless(UPDATER, "Set HORI_UPDATER for release tests")
    def test_reconstruction(self):
        tables = extract_tables(UPDATER)
        for kind, folder in (("ram", "build-ram"), ("flash", "build")):
            data = Path("../sdk-midi", folder, "probe.bin").read_bytes()
            blank = template(kind, data)
            self.assertEqual(restore(kind, blank, tables), data)
            for damaged, params in ((blank, bytes(408)), (blank, tables[:-1]),
                                    (blank[:-1], tables), (data, tables)):
                with self.assertRaises(ValueError):
                    restore(kind, damaged, params)

    @unittest.skipUnless(UPDATER and HELPER, "Set PACKAGED_HELPER and HORI_UPDATER")
    def test_packaged_helper(self):
        def call(*args):
            return subprocess.check_output([HELPER, *args], timeout=30).strip()
        self.assertEqual(call("self-test"), base64.b64encode(b"ready"))
        tables = call("import", UPDATER)
        self.assertEqual(base64.b64decode(tables, validate=True), extract_tables(UPDATER))
        from synth_layout import validate_target
        prepared = base64.b64decode(call("prepare", UPDATER), validate=True)
        self.assertEqual(prepared[:408], extract_tables(UPDATER))
        if os.getenv("OCARINA_PERSISTENT_USB") == "1":
            from synth_layout import USB_TARGET
            from release import digest
            self.assertEqual(digest(prepared[408:408+20480]), USB_TARGET)
        else:
            validate_target("install", prepared[408:408+20480])
        validate_target("restore", prepared[408+20480:])
        for action in ("install", "restore"):
            self.assertTrue(call(action, "1", "AA==", "confirm-permanent").startswith(b"ERROR|"))
            self.assertTrue(call(action, "1", "AA==").startswith(b"ERROR|"))
        exported = base64.b64decode(call("export", tables), validate=True)
        self.assertEqual(exported, Path("../sdk-midi/build/probe.bin").read_bytes())
        for args in (("import", __file__), ("export", "AA=="), ("flash",)):
            self.assertTrue(call(*args).startswith(b"ERROR|"))
