"""Maintainer step. Require the pinned Song Mode builds and matching Jieli SDK."""
from pathlib import Path
import synth_layout
from release import template, digest, LOADER, restore, extract_tables
import os

here = Path(__file__).resolve().parent
out = here / "build/resources"
sdk = Path(os.environ.get("OCARINA_SCRATCH") or here.parent / "toolchain") / "fw-AD16N"
loader = (sdk / "sdk/apps/app/post_build/uc03/uc03loader.bin").read_bytes()
if digest(loader) != LOADER:
    raise SystemExit("Wrong UC03 helper")
tables = extract_tables(os.environ["HORI_UPDATER"])
out.mkdir(parents=True, exist_ok=True)
for name, directory in [("ram", "build-ram"), ("flash", "build"), ("synth_ram", "build-ram/synth"), ("synth_flash", "build/synth")]:
    image = (here.parent / "sdk-midi" / directory / "probe.bin").read_bytes()
    stripped = template(name, image)
    if restore(name, stripped, tables) != image:
        raise SystemExit("Reconstruction mismatch")
    (out / (name + ".template")).write_bytes(stripped)
(out / "uc03loader.bin").write_bytes(loader)
(out / "Jieli-LICENSE.txt").write_bytes((sdk / "LICENSE").read_bytes())
