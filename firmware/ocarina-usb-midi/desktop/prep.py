"""Stage verified resources from a release ZIP or a maintainer build."""
import argparse
import io
import os
from pathlib import Path
from tempfile import TemporaryDirectory
from zipfile import ZipFile

from engine import ROOT, HERE, LOADER, digest, prepare

MAC_ZIP = "d615530a86d509acff5030d73dd4310e54f2f766953b712ef9492d2bbc51d6e0"
FILES = ("ram.template", "flash.template", "isd/uc03loader.bin", "Jieli-LICENSE.txt")


def release_files(path):
    from PyInstaller.archive.readers import CArchiveReader

    data = path.read_bytes()
    if digest(data) != MAC_ZIP:
        raise ValueError("Expected the original Ocarina-MIDI-0.2.3-macOS-arm64.zip from GitHub.")
    base = "Ocarina MIDI.app/Contents/"
    with ZipFile(io.BytesIO(data)) as archive, TemporaryDirectory() as tmp:
        helper = Path(tmp) / "device"
        helper.write_bytes(archive.read(base + "Helpers/device"))
        reader = CArchiveReader(str(helper))
        files = {name: reader.extract(name) for name in FILES if name != "Jieli-LICENSE.txt"}
        files["Jieli-LICENSE.txt"] = archive.read(base + "Resources/Jieli-LICENSE.txt")
        return files


def local_files(source):
    result = {}
    for name in FILES:
        origin = source / name
        if not origin.exists():
            origin = source / Path(name).name
        result[name] = origin.read_bytes()
    return result


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--release", type=Path, help="Unmodified Mac 0.2.3 ZIP")
    args = parser.parse_args()
    if not os.environ.get("HORI_UPDATER"):
        parser.error("Set HORI_UPDATER to the official NSX-261 update_V077.exe path.")
    source = Path(os.getenv("OCARINA_RESOURCES", HERE.parent / "macos/build/resources"))
    files = release_files(args.release) if args.release else local_files(source)
    if digest(files["isd/uc03loader.bin"]) != LOADER:
        raise ValueError("Wrong reader.")
    (ROOT / "isd").mkdir(exist_ok=True, parents=True)
    for name in FILES:
        (ROOT / name).write_bytes(files[name])
    prepare(os.environ["HORI_UPDATER"])
    print("Verified the reader and both firmware images.")


if __name__ == "__main__":
    main()
