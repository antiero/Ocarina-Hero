"""Assemble the offline Qt source kit from a verified local USB preview."""
import os
from pathlib import Path
from zipfile import ZipFile, ZIP_DEFLATED
from engine import ARTIFACTS, ROOT, HERE, USB_PROFILE, LOADER, digest, prepare

if not USB_PROFILE:
    raise SystemExit("Set OCARINA_PERSISTENT_USB=1 and run prep.py first")
prepare(os.environ["HORI_UPDATER"])
if digest((ROOT/"isd/uc03loader.bin").read_bytes()) != LOADER:
    raise SystemExit("Wrong reader")
kit = ROOT/"Ocarina-Hero-0.4.3-preview-Qt-source.zip"
files = {
    "desktop": (HERE, ["app.py","engine.py","prep.py","pack.py","windows_disk.py",
                       "usb_settings.py","test_engine.py","test_ui.py","test_usb_settings.py",
                       "requirements.txt","ocarina.png","wordmark.png","USB-PREVIEW.md"]),
    "resources": (ROOT, [*ARTIFACTS, "isd/uc03loader.bin","Jieli-LICENSE.txt"]),
    "macos": (HERE.parent/"macos",["layout.py","synth_layout.py","release.py","flash_usb.py"]),
    "tools": (HERE.parent/"tools",["uc03.py","mac_load_helper.py","mac_uboot_read.py"]),
}
with ZipFile(kit,"w",ZIP_DEFLATED) as archive:
    archive.write(HERE.parents[2]/"LICENSE","LICENSE")
    archive.write(HERE/"USB-PREVIEW.md","README.md")
    for folder,(source,names) in files.items():
        for name in names:
            archive.write(source/name,folder+"/"+name)
print(kit, digest(kit.read_bytes()))
