"""Build the same UI on Windows or Linux. Only the allowlisted files are bundled."""
from pathlib import Path
import sys
import subprocess
import os
import shutil

from engine import ROOT, HERE, LOADER, digest, prepare, ARTIFACTS, USB_PROFILE

os.chdir(HERE)
if not sys.platform.startswith(("win", "linux")):
    raise SystemExit("Build inside Windows or Linux.")
if digest((ROOT / "isd/uc03loader.bin").read_bytes()) != LOADER:
    raise SystemExit("Wrong reader.")
prepare(os.environ["HORI_UPDATER"])
args = [sys.executable, "-m", "PyInstaller", "--noconfirm", "--clean", "--windowed",
        "--name", "Ocarina-Hero", "--paths", "../tools", "--paths", "../macos",
        "--specpath", "build", "--workpath", "build/work", "--distpath", "build/dist",
        "--hidden-import", "encodings.gb2312"]
if USB_PROFILE:
    args += ["--collect-all", "rtmidi"]
if sys.platform == "win32":
    from PySide6.QtGui import QImage
    if not QImage("ocarina.png").scaledToWidth(256).save("build/ocarina.ico"):
        raise ValueError("Icon generation failed.")
    args += ["--onefile", "--uac-admin", "--icon", str(ROOT / "ocarina.ico")]
for item in [*ARTIFACTS, "isd/uc03loader.bin", "Jieli-LICENSE.txt"]:
    args += ["--add-data", f"{ROOT/item}:{Path(item).parent}"]
args += ["--add-data", f"{HERE/'ocarina.png'}:.", "--add-data", f"{HERE/'wordmark.png'}:.", str(HERE/"app.py")]
subprocess.run(args, check=True)
