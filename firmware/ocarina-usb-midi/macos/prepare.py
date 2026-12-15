"""Maintainer step. Require the pinned Song Mode builds and matching Jieli SDK."""
from pathlib import Path
import synth_layout
from release import template, digest, LOADER, restore, extract_tables
import os

here = Path(__file__).resolve().parent
persistent = os.getenv("OCARINA_PERSISTENT_USB") == "1"
out = here / ("build/usb-resources" if persistent else "build/resources")
if persistent:
    synth_layout.use_usb_candidate()
sdk = Path(os.environ.get("OCARINA_SCRATCH") or here.parent / "toolchain") / "fw-AD16N"
loader = (sdk / "sdk/apps/app/post_build/uc03/uc03loader.bin").read_bytes()
if digest(loader) != LOADER:
    raise SystemExit("Wrong UC03 helper")
tables = extract_tables(os.environ["HORI_UPDATER"])
out.mkdir(parents=True, exist_ok=True)
for name, directory in [("ram", "build-ram"), ("flash", "build"), ("synth_ram", "build-ram/synth"), ("synth_flash", "build/synth")]:
    if persistent and name == "synth_ram":
        directory = "build-ram/audio"
    if persistent and name == "synth_flash":
        directory = "build/persistent-usb"
    image = (here.parent / "sdk-midi" / directory / "probe.bin").read_bytes()
    stripped = template(name, image)
    if restore(name, stripped, tables) != image:
        raise SystemExit("Reconstruction mismatch")
    (out / (name + ".template")).write_bytes(stripped)
(out / "uc03loader.bin").write_bytes(loader)
(out / "Jieli-LICENSE.txt").write_bytes((sdk / "LICENSE").read_bytes())
