"""Keep the 0.77 partition map, resources and boot sectors byte-identical."""
import binascii
import struct
from release import checked, digest, stock_package, transform

SIZE = 0x80000
START = 0x2000
END = 0x5000
APP_END = 0x32100
SECTOR = 4096
ORDER = (0x3000, 0x4000, 0x2000)


def update_entry(data, pos, content):
    struct.pack_into("<H", data, pos + 2, binascii.crc_hqx(content, 0))
    crc = binascii.crc_hqx(data[pos + 2:pos + 32], 0)
    struct.pack_into("<H", data, pos, crc)


def prefixes(path, song):
    return build_prefixes(path, checked("flash", song), END)


def build_prefixes(path, song, end):
    archive, seed = stock_package(path)
    original = archive[START:APP_END]
    plain = bytearray(transform(original, seed))
    # Preserve the original slot length, padding, VM and EEPROM boundaries.
    # Only the executable prefix and two pairs of CRCs change.
    plain[256:256 + len(song)] = song
    update_entry(plain, 32, plain[256:])
    update_entry(plain, 0, plain[32:])
    encoded = transform(plain, seed)
    if encoded[end-START:] != original[end-START:]:
        raise ValueError("Unexpected changes beyond the application prefix.")
    return {"install": encoded[:end-START], "restore": original[:end-START]}


PREVIOUS_SONG = "28e18aad6c34ec6d5cbe61b52bcaccb17ddca6080858773a0b8cb5c3ff04f285"
TARGETS = {
    "install": "6e5a3e411e1b93baffb6c236163286a790520b458954b3d0d4ab81a9ff598eb9",
    "restore": "5abb0d17fc13f5dff84b271eea4b075a6b1d9e44a53a785c6a88887cbf95bd89",
}
BOOT = "c77eea94bf408b91b4d9bf09813d14efb7b8fa62c3005ca835ccd39a96e9799b"
TAIL = "d4751d3f4e6a5e835b6091c6a638fcaa9a3374ca657ccdbf244bb8a7d7ffa2ba"
HEADER = "4165779c9bd6ec19d3c874aa6d9640978d10fba000565914f6d9b93a13a322d1"


def validate_target(action, data):
    if action not in TARGETS or len(data) != END-START or digest(data) != TARGETS[action]:
        raise ValueError("Invalid release for this operation.")


def plan(before, action, target):
    validate_target(action, target)
    if (len(before) != SIZE or digest(before[:32]) != HEADER or
            digest(before[32:START]) != BOOT or digest(before[END:APP_END]) != TAIL):
        raise ValueError("Unsupported layout. Only the verified HORI 0.77 layout is supported.")
    current = digest(before[START:END])
    if current == TARGETS[action]:
        raise ValueError("This firmware is already installed.")
    if current not in TARGETS.values() and not (action == "restore" and current == PREVIOUS_SONG):
        raise ValueError("Unrecognised application. Use HORI recovery.")
    return before[:START] + target + before[END:]


def execute(io, action, target, backup_hash):
    validate_target(action, target)
    return write_verified(io, action, target, backup_hash, plan, ORDER)


def write_verified(io, action, target, backup_hash, plan, order):
    before = io.read(0, SIZE)
    if digest(before) != backup_hash or io.read(0, SIZE) != before:
        raise ValueError("Device differs from backup. Make a fresh backup.")
    after = plan(before, action, target)
    try:
        for base in order:
            expected = after[base:base+SECTOR]
            if io.read(base, SECTOR) != before[base:base+SECTOR]:
                raise RuntimeError("Unexpected sector contents.")
            io.erase(base)
            if io.read(base, SECTOR) != b"\xff" * SECTOR:
                raise RuntimeError("Erase verification failed.")
            for offset in range(0, SECTOR, 256):
                io.program(base + offset, expected[offset:offset+256])
            if io.read(base, SECTOR) != expected:
                raise RuntimeError("Sector readback failed.")
        if io.read(0, SIZE) != after:
            raise RuntimeError("Final verification failed.")
    except Exception as error:
        raise RuntimeError("Write interrupted. Keep your backup and use HORI recovery. " + str(error)) from error
    return digest(after).encode()
