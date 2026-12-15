"""Run the pinned local USB capture trial using the existing RAM transport."""
import hashlib
import os
from pathlib import Path
import sys
from mac_run_probe import run_image, RAMHelperBOT

root = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(root / "macos"))
from usb_session import claim_as_user

if __name__ == "__main__":
    image = (root / "sdk-midi/build-ram/audio/probe.bin").read_bytes()
    if hashlib.sha256(image).hexdigest() != "2931ad8ad6c3c9bfa84fb822d0e6dc0804288b6bc6e2c8a39cbcef110144f6bf":
        raise SystemExit("Unexpected audio image. Review the build before updating the pin.")
    if not (root / "isd/uc03loader.bin").is_file():
        raise SystemExit("Missing UC03 loader for the active-helper check.")
    uid = os.stat("/dev/console").st_uid
    RAMHelperBOT.claim_context = staticmethod(lambda: claim_as_user(uid))
    raise SystemExit(run_image(root, image))
