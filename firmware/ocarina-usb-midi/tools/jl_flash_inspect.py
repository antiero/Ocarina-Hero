#!/usr/bin/env python3
"""Read-only inspector for a UC03 flash dump (no device access).

Decrypts the app area with the chip key, walks the JLFS entries, verifies the
header/data CRCs, and (optionally) checks that a firmware image is stored
bit-exact at the app offset. Needs the 16-bit chip key (not stored in git).

  python3 tools/jl_flash_inspect.py dump.bin --key 0x1E81 --fw sdk-midi/build/probe.bin
"""
import argparse, struct, sys

def crc16(data, crc=0):
    for b in data:
        crc ^= b << 8
        for _ in range(8):
            crc = ((crc << 1) ^ 0x1021) & 0xFFFF if crc & 0x8000 else (crc << 1) & 0xFFFF
    return crc

def enc(buf, off, size, key):
    for i in range(size):
        buf[off + i] ^= key & 0xFF
        key = ((key << 1) ^ (0x1021 if key & 0x8000 else 0)) & 0xFFFF

def sfc(buf, off, size, base, key, block=32):
    for i in range(0, size, block):
        enc(buf, off + i, min(size - i, block), key ^ ((off + i - base) >> 2))

def entries(buf, base, count):
    for k in range(count):
        e = bytes(buf[base + 32 * k: base + 32 * k + 32])
        hcrc, dcrc, off, size, fl, rs, idx, name = struct.unpack('<HHIIBBH16s', e)
        if hcrc == 0xFFFF and off == 0xFFFFFFFF: break
        yield dict(hcrc=hcrc, hcrc_ok=crc16(e[2:]) == hcrc, dcrc=dcrc, off=off, size=size,
                   flags=fl, idx=idx, name=name.split(b'\0')[0].decode('latin1'))

def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument('dump'); ap.add_argument('--key', required=True, type=lambda s: int(s, 0))
    ap.add_argument('--fw'); ap.add_argument('--base', type=lambda s: int(s, 0), default=0x2000)
    ap.add_argument('--span', type=lambda s: int(s, 0), default=0x6000)
    a = ap.parse_args()
    raw = bytearray(open(a.dump, 'rb').read())
    sfc(raw, a.base, a.span, a.base, a.key)
    ok = True
    for e in entries(raw, a.base, 8):
        print('%-14s off=%#x size=%#x flags=%02x hdr-crc=%s' % (e['name'], e['off'], e['size'], e['flags'], 'ok' if e['hcrc_ok'] else 'BAD'))
        ok &= e['hcrc_ok']
        if e['name'] == 'app.bin':
            app = bytes(raw[a.base + e['off']: a.base + e['off'] + e['size']])
            good = crc16(app) == e['dcrc']; ok &= good
            print('  app data crc %04x: %s' % (e['dcrc'], 'ok' if good else 'BAD'))
            if a.fw:
                fw = open(a.fw, 'rb').read()
                same = app[:len(fw)] == fw; ok &= same
                print('  matches %s: %s' % (a.fw, 'YES, bit-exact' if same else 'NO'))
    print('RESULT:', 'consistent' if ok else 'PROBLEMS FOUND')
    sys.exit(0 if ok else 1)

if __name__ == '__main__':
    main()
