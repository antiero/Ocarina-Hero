"""Single page experiment for the pinned RAM helper. No erase or retry.
The caller retains a verified two-pass preflight backup before attempting save.
"""
import binascii
from storage_check import PAGE, SIZE, check_before, check_after, encode
from uc03 import cdb


def capture(usb, stage, start=0, end=SIZE):
    if not getattr(usb, 'helper_ready', False):
        raise ValueError('Flash identity not verified')
    result = bytearray()
    for pos in range(start, end, 128):
        try:
            block = usb.helper_command(cdb(b'\xfd\x05', pos, 128), size=128)
            if len(block) != 128:
                raise ValueError('Short read')
            result.extend(block)
        except Exception as exc:
            raise RuntimeError(f'{stage} at {pos:#x}: {exc}') from exc
    return bytes(result)


def read_twice(usb):
    first = capture(usb, 'First read')
    if first != capture(usb, 'Second read'):
        raise ValueError('Flash reads differ')
    return first


def save_once(usb, stock, seed, backup, values):
    check_before(backup, stock, seed)
    record = encode(values)
    if read_twice(usb) != backup:
        raise ValueError('Flash differs from preflight')
    page = record.ljust(256, b'\xff')
    if PAGE % 256 or len(record) != 32 or backup[PAGE:PAGE+256] != b'\xff'*256:
        raise ValueError('Expected a blank aligned page')
    command = bytearray(cdb(b'\xfb\x04', PAGE, 256))
    command[8] = 0
    command[9:11] = binascii.crc_hqx(page, 0).to_bytes(2, 'little')
    if capture(usb, 'Page preflight', PAGE, PAGE+256) != backup[PAGE:PAGE+256]:
        raise ValueError('Page changed before save')
    try:
        usb.transfer(bytes(command), 0, page)
    except Exception as exc:
        raise RuntimeError(f'Page transfer not confirmed: {exc}') from exc
    if capture(usb, 'Immediate readback', PAGE, PAGE+256) != page:
        raise ValueError('Page did not match after write')
    return check_after(backup, capture(usb, 'Page verified, full check'), values)


def verify_reconnect(usb, stock, seed, backup, values):
    check_before(backup, stock, seed)
    return check_after(backup, read_twice(usb), values)
