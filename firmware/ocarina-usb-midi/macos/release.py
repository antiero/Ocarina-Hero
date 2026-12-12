"""Offline import of the exact NSX-261 0.77 Windows download. Never executes it."""
import hashlib
from pathlib import Path
import zlib

UPDATER = "4c29f53165b8240aa823b2df18961ff958b304843fd93ad0c6a01e70af9bbbd2"
LOADER = "06ef8fb19f7a46aae3d079469bae6b7ecd684ddc3fc68006496619baba12e78f"
# Image hash, size and offsets of the audio filter and twelve input masks.
IMAGES = {
    "ram": ("837fc147ce9cc348e01a585cc028ae3b7c46e8b04c1513c59afe5a972071ad1b", 9472, 7876, 8772),
    "flash": ("e7d8539aa2c1db6fff170c0b82c72c493318327969db2bf79ebf949444122e52", 9528, 7932, 8828),
}
TABLES = ((0x1EB8, 384), (0x2416A, 24))


def digest(data):
    return hashlib.sha256(data).hexdigest()


def checked(kind, data):
    expected, size, *_ = IMAGES[kind]
    if len(data) != size or digest(data) != expected:
        raise ValueError(f"Unexpected {kind} image. Check the Song Mode release.")
    return data


def template(kind, data):
    result = bytearray(checked(kind, data))
    for offset, (_, length) in zip(IMAGES[kind][2:], TABLES):
        result[offset:offset + length] = bytes(length)
    return bytes(result)


def restore(kind, blank, tables):
    if len(tables) != 408:
        raise ValueError("Incomplete HORI tables.")
    data = bytearray(blank)
    for offset, (_, length) in zip(IMAGES[kind][2:], TABLES):
        if any(data[offset:offset + length]):
            raise ValueError("Invalid firmware template.")
        data[offset:offset + length], tables = tables[:length], tables[length:]
    return checked(kind, bytes(data))


def stock_package(path):
    path = Path(path)
    if not path.is_file() or path.stat().st_size != 7442528:
        raise ValueError("Choose the original NSX-261 update_V077.exe file.")
    with path.open("rb") as source:
        exe = source.read(7442529)
    if digest(exe) != UPDATER:
        raise ValueError("This file does not match the tested HORI 0.77 updater.")
    archive = zlib.decompress(exe[7211524:])
    if len(archive) != 266240:
        raise ValueError("Invalid 0.77 archive.")
    # The 0.77 JLFS configuration provides the per-block SFC decoding seed.
    cfg = archive[10448:10480]
    threshold = sum(cfg[:16]) & 255
    if threshold >= 224:
        threshold = 170
    elif threshold <= 16:
        threshold = 85
    seed = sum(1 << i for i in range(16) if (cfg[16+i] ^ cfg[15-i]) < threshold)
    return archive[4608:], seed


def transform(data, seed, start=0):
    result = bytearray()
    for index, value in enumerate(data, start):
        if index % 32 == 0:
            state = seed ^ (index >> 2)
        result.append(value ^ (state & 255))
        state = ((state << 1) ^ (0x1021 if state & 0x8000 else 0)) & 65535
    return bytes(result)


def extract_tables(path):
    archive, seed = stock_package(path)
    plain = transform(archive[8192:0x32100], seed)[256:]
    return b"".join(plain[pos:pos + length] for pos, length in TABLES)
