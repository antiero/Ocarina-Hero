"""Local SysEx experiment. Only prepare and run a pinned RAM image."""
import base64
import contextlib
import io
import os
from pathlib import Path
import sys
from release import LOADER, IMAGES, digest, extract_tables, template, restore

IMAGES["trial"] = ('0617e7d4ca996ddaf1a27fbd5b634f6523b207a8e935adf9a1f7bf40bbdea600', 16644, 9912, 16026)


USB_IMAGE = ("2931ad8ad6c3c9bfa84fb822d0e6dc0804288b6bc6e2c8a39cbcef110144f6bf", 16876, 10056, 16182)


def run(args):
    if not getattr(sys, "frozen", False) and args == ["stage-usb"]:
        IMAGES["trial"] = USB_IMAGE
        image = Path("../sdk-midi/build-ram/audio/probe.bin").read_bytes()
        Path("build/usb.template").write_bytes(template("trial", image))
        return b"ready"
    if not getattr(sys, "frozen", False) and args == ["stage"]:
        image = Path("../sdk-midi/build-ram/split/probe.bin").read_bytes()
        Path("build/trial.template").write_bytes(template("trial", image))
        return b"ready"
    root = Path(sys._MEIPASS)
    if (root/"usb.template").is_file():
        IMAGES["trial"] = USB_IMAGE
        blank = (root/"usb.template").read_bytes()
    else:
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
