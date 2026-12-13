"""Local SysEx experiment. Only prepare and run a pinned RAM image."""
import base64
import contextlib
import io
import os
from pathlib import Path
import sys
from release import LOADER, IMAGES, digest, extract_tables, template, restore

IMAGES["trial"] = ('8a82c136c8d7fada8ed46bb86b82831b808948a4e1ed99637d50b7aadffef69b', 17276, 10544, 16658)


def run(args):
    if not getattr(sys, "frozen", False) and args == ["stage"]:
        image = Path("../sdk-midi/build-ram/synth/probe.bin").read_bytes()
        Path("build/trial.template").write_bytes(template("trial", image))
        return b"ready"
    root = Path(sys._MEIPASS)
    blank = (root/"trial.template").read_bytes()
    if digest((root/"isd/uc03loader.bin").read_bytes()) != LOADER:
        raise ValueError("Unexpected USB helper")
    if len(args)==2 and args[0]=="prepare" and os.geteuid()!=0:
        tables = extract_tables(args[1])
        restore("trial", blank, tables)
        return tables
    if len(args)!=3 or args[0]!="try" or os.geteuid()!=0:
        raise ValueError("RAM trial only")
    uid = int(args[1])
    if uid<=0 or os.stat("/dev/console").st_uid!=uid:
        raise PermissionError("Use the active Mac account")
    from usb_session import claim_as_user
    from mac_load_helper import RAMHelperBOT
    from mac_run_probe import run_image
    RAMHelperBOT.claim_context = staticmethod(lambda: claim_as_user(uid))
    image = restore("trial", blank, base64.b64decode(args[2], validate=True))
    if run_image(root, image):
        raise RuntimeError("MIDI did not appear. Reconnect holding PLAY.")
    return b"ready"


if __name__ == "__main__":
    try:
        with contextlib.redirect_stdout(io.StringIO()):
            result = run(sys.argv[1:])
        print(base64.b64encode(result).decode())
    except Exception as error:
        print("ERROR|" + str(error)[:180])
        if not getattr(sys, "frozen", False):
            raise
