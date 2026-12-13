"""Stage the verified resources from the existing firmware build."""
from pathlib import Path
import shutil
import os
from engine import ROOT, HERE, LOADER, digest, prepare

source = Path(os.getenv("OCARINA_RESOURCES", HERE.parent / "macos/build/resources"))
(ROOT/"isd").mkdir(exist_ok=True, parents=True)
for name in ("ram.template", "flash.template", "Jieli-LICENSE.txt", "uc03loader.bin"):
    dest = ROOT / "isd" if name.endswith(".bin") else ROOT
    origin = source/name
    if name == "uc03loader.bin" and not origin.exists():
        origin = source/"isd"/name
    shutil.copyfile(origin, dest/name)
if digest((ROOT/"isd/uc03loader.bin").read_bytes()) != LOADER:
    raise ValueError("Wrong reader.")
prepare(os.environ["HORI_UPDATER"])
