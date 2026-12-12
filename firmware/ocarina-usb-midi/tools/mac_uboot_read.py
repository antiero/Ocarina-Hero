#!/usr/bin/env python3
"""Read-only UC03 ROM protocol check; no loader upload or flash commands."""
import argparse
from contextlib import nullcontext
import binascii
import hashlib
import json
from datetime import datetime, timezone
from pathlib import Path
import struct
import sys
import time
import usb.core
import usb.util
from usb.backend import libusb1

def decode_mengli(data):
    # Same CRC-1021 scrambling as jltech/cipher.py; stdlib avoids crcmod dependency.
    magic = "孟黎我爱你，玉林".encode('gb2312')
    crc = binascii.crc_hqx(b'\xff\xff', 0xffff)
    result = bytearray(data)
    for i in range(len(result)):
        crc = binascii.crc_hqx(magic[i % len(magic):i % len(magic)+1], crc)
        result[i] ^= crc & 0xff
    return bytes(result)

def boot_device():
    library = Path(getattr(sys, '_MEIPASS', '/opt/homebrew/lib')) / 'libusb-1.0.dylib'
    backend = libusb1.get_backend(find_library=lambda _: str(library))
    if backend is None:
        raise RuntimeError('Homebrew libusb unavailable')
    matches = list(usb.core.find(find_all=True, idVendor=0x4c4a, idProduct=0x3435, backend=backend))
    if len(matches) != 1:
        raise RuntimeError('Expected exactly one UC03 bootloader; found '+str(len(matches)))
    device = matches[0]
    interface = next(i for i in device[0] if i.bInterfaceClass == 8 and i.bInterfaceSubClass == 6 and i.bInterfaceProtocol == 0x50)
    return device, interface

class ReadOnlyBOT:
    """SCSI bulk-only transport restricted to INQUIRY and small ROM reads."""
    def __init__(self):
        self.device = None
        self.intf = None
        self.detached = self.claimed = False
        self.tag = 0
        self.residue_warnings = 0

    def __enter__(self):
        self.device, self.intf = boot_device()
        try:
            self.device.detach_kernel_driver(self.intf.bInterfaceNumber)
            self.detached = True
            # Give macOS time to release the interface without reattaching
            # the storage driver between transient claim failures.
            for delay in (0.15, 0.4, 0.9):
                time.sleep(delay)
                try:
                    with getattr(self, 'claim_context', nullcontext)():
                        usb.util.claim_interface(self.device, self.intf.bInterfaceNumber)
                    break
                except usb.core.USBError as error:
                    print(f'USB claim failed after {delay}s: {error.backend_error_code}', flush=True)
                    if delay == 0.9 or error.backend_error_code not in (-99, -6):
                        raise
            self.claimed = True
            self.ep_in = next(e for e in self.intf if (e.bmAttributes & 3) == 2 and (e.bEndpointAddress & 0x80))
            self.ep_out = next(e for e in self.intf if (e.bmAttributes & 3) == 2 and not (e.bEndpointAddress & 0x80))
            print('UC03 interface claimed.', flush=True)
            inquiry = self.read(bytes([0x12,0,0,0,36,0]), 36)
            vendor = inquiry[8:16].decode('ascii').strip()
            product = inquiry[16:32].decode('ascii').strip()
            print('INQUIRY:', vendor, product, inquiry[32:36].decode('ascii'), flush=True)
            if (vendor, product) != ('UC03', 'UBOOT1.00'):
                raise RuntimeError('Unexpected bootloader identity; stopping')
            return self
        except BaseException:
            self.close()
            raise

    def read(self, cdb, length):
        # ROM command is FD07: address (BE32), size (BE16), FF padding.
        inquiry = cdb == bytes([0x12,0,0,0,36,0]) and length == 36
        rom = (len(cdb) == 16 and cdb[:2] == b'\xfd\x07'
               and 0 < length <= 64 and cdb[6:8] == length.to_bytes(2,'big')
               and cdb[8:] == b'\xff'*8
               and 0 <= int.from_bytes(cdb[2:6],'big')
               and int.from_bytes(cdb[2:6],'big')+length <= 0x10000)
        if not (inquiry or rom):
            raise ValueError('Only INQUIRY or bounded ROM reads are allowed')
        self.tag = (self.tag + 1) & 0xffffffff
        cbw = struct.pack('<4sIIBBB', b'USBC', self.tag, length, 0x80, 0, len(cdb)) + cdb.ljust(16,b'\0')
        if self.ep_out.write(cbw, timeout=2000) != 31:
            raise RuntimeError('Short command write')
        data = bytes(self.ep_in.read(length, timeout=2000))
        csw = bytes(self.ep_in.read(13, timeout=2000))
        try:
            residue = self.check_status(csw, self.tag, length, len(data), allow_full_residue=rom)
        except RuntimeError:
            print('Rejected payload:', data.hex(' '), flush=True)
            raise
        if residue:
            self.residue_warnings += 1
            if self.residue_warnings <= 6:
                print(f'Diagnostic: received {len(data)} bytes; ROM reports full residue={residue}.', flush=True)
        return data

    @staticmethod
    def check_status(csw, tag, expected, received, allow_full_residue=False):
        if len(csw) != 13:
            raise RuntimeError('Invalid status size: '+str(len(csw)))
        signature, actual_tag, residue, status = struct.unpack('<4sIIB', csw)
        valid_residue = residue == 0 or (allow_full_residue and residue == expected)
        if signature != b'USBS' or actual_tag != tag or not valid_residue or status != 0 or received != expected:
            raise RuntimeError('Unsuccessful/incomplete transfer: '+csw.hex()+f' ({received}/{expected} bytes)')
        return residue

    def close(self):
        if self.device is None:
            return
        try:
            if self.claimed:
                try:
                    usb.util.release_interface(self.device, self.intf.bInterfaceNumber)
                except usb.core.USBError as error:
                    print('Release failed:', error)
                self.claimed = False
            if self.detached:
                try:
                    self.device.attach_kernel_driver(self.intf.bInterfaceNumber)
                    print('macOS driver reattached.', flush=True)
                except (usb.core.USBError,NotImplementedError) as error:
                    print('Reattach failed:',error,'— unplug/replug the Ocarina.')
                self.detached = False
        finally:
            usb.util.dispose_resources(self.device)
            self.device = None

    def __exit__(self, *args):
        self.close()

def rom_read(transport, address, size):
    cdb = b'\xfd\x07' + address.to_bytes(4,'big') + size.to_bytes(2,'big') + b'\xff'*8
    return transport.read(cdb, size)

def jump_target(address, data):
    if len(data) != 4:
        raise ValueError('Expected 4-byte jump')
    first, second = struct.unpack('<HH', data)
    if first & 0xffc0 != 0xeac0:
        raise ValueError('Not a pi32v2 goto.l instruction')
    value = ((first & 0x3f) << 16) | second
    if value & (1 << 21):
        value -= 1 << 22
    return address + 4 + value * 2

def differing_ranges(first, second):
    if len(first) != len(second):
        raise ValueError('Capture lengths differ')
    ranges = []
    for offset, (a, b) in enumerate(zip(first, second)):
        if a == b:
            continue
        if ranges and ranges[-1][1] == offset:
            ranges[-1][1] = offset + 1
        else:
            ranges.append([offset, offset + 1])
    return ranges

def dump_rom(transport, known_blocks):
    captures = Path(__file__).resolve().parents[1] / 'captures'
    captures.mkdir(exist_ok=True)
    stamp = datetime.now(timezone.utc).strftime('%Y%m%dT%H%M%S%fZ')
    passes = []
    paths = []
    for number in (1, 2):
        output = bytearray()
        destination = captures / (f'uc03-rom-UNVERIFIED-{stamp}-pass{number}.bin')
        # Preserve acquired bytes even if a later transfer or validation fails.
        with destination.open('xb') as handle:
            for address in range(0, 0x10000, 64):
                block = rom_read(transport, address, 64)
                handle.write(block)
                output.extend(block)
                if (address + 64) % 0x2000 == 0:
                    print(f'ROM pass {number}/2: {address+64}/65536 bytes', flush=True)
        passes.append(bytes(output))
        paths.append(str(destination))
        print('Diagnostic capture saved:', destination, flush=True)
    ranges = differing_ranges(*passes)
    report = {
        'status': 'UNVERIFIED', 'files': paths,
        'sha256': [hashlib.sha256(data).hexdigest() for data in passes],
        'different_bytes': sum(end-start for start,end in ranges),
        'different_ranges_end_exclusive': ranges,
        'known_reads_match': [all(data[address:address+len(known)] == known
             for address,known in known_blocks.items()) for data in passes],
        'vector_errors': [], 'spot_reads': []
    }
    for index,data in enumerate(passes,1):
        for address in range(0xfd4c, 0xfd8c, 4):
            try:
                target = jump_target(address, data[address:address+4])
                if not 0 <= target < 0x10000:
                    raise ValueError('ROM vector target out of range')
            except ValueError as error:
                report['vector_errors'].append({'pass':index,'address':address,'error':str(error)})
    print('Different bytes:', report['different_bytes'], flush=True)
    print('Different ranges:', len(ranges), flush=True)
    for start,end in ranges[:16]:
        print(f'  0x{start:04x}..0x{end-1:04x} ({end-start} bytes)', flush=True)
    print('Initial jump-table reads match captures:', report['known_reads_match'], flush=True)
    # Reread a few differing blocks immediately to distinguish live data from
    # a pass-wide/sequence-related problem. Keep all results for inspection.
    offsets = sorted({start & ~63 for start,_ in ranges})[:8]
    for address in offsets:
        first = rom_read(transport,address,64)
        second = rom_read(transport,address,64)
        report['spot_reads'].append({'address':address,'first_hex':first.hex(),
            'second_hex':second.hex(),'repeat_matches':first==second})
        print(f'Spot read 0x{address:04x}: immediate repeat matches={first==second}',flush=True)
    verified = not ranges and all(report['known_reads_match']) and not report['vector_errors']
    if verified:
        report['status'] = 'CONSISTENT_ROM_CAPTURE'
    report_path = captures / (f'uc03-rom-comparison-{stamp}.json')
    with report_path.open('x') as handle:
        json.dump(report,handle,indent=2)
        handle.write('\n')
    print('Comparison report:',report_path,flush=True)
    print('Capture status:',report['status'],flush=True)
    return verified

def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--dump-rom', action='store_true', help='Capture the 64 KiB address window twice; save unverified diagnostics and a comparison under captures/')
    args = parser.parse_args()
    try:
        with ReadOnlyBOT() as transport:
            blocks = {}
            for address, size in [(0xfd4c,64),(0xfd50,16),(0xfea4,16)]:
                print(f'Reading ROM 0x{address:08x}, {size} bytes...',flush=True)
                first = rom_read(transport,address,size)
                second = rom_read(transport,address,size)
                print('Repeat read matches:', first == second, flush=True)
                print('Wire bytes:    ',first.hex(' '),flush=True)
                print('MengLi decoded:',decode_mengli(first).hex(' '),flush=True)
                blocks[address] = first
                if first != second:
                    raise RuntimeError('Unstable ROM read; stopping')
            raw_match = blocks[0xfd50] == blocks[0xfd4c][4:20]
            decoded_match = decode_mengli(blocks[0xfd50]) == decode_mengli(blocks[0xfd4c])[4:20]
            print('Overlapping address check (wire bytes):', raw_match)
            print('Overlapping address check (MengLi decoded):', decoded_match)
            if not raw_match:
                raise RuntimeError('Raw ROM overlap mismatch; stopping')
            for address, name in [(0xfd50, 'wdt_clear'), (0xfd54, 'delay'), (0xfd58, 'nvram_set_boot_state')]:
                offset = address - 0xfd4c
                target = jump_target(address, blocks[0xfd4c][offset:offset+4])
                if not 0 <= target < 0x10000:
                    raise RuntimeError('Invalid ROM vector target')
                print(f'ROM vector {name}: 0x{address:04x} -> 0x{target:04x}')
            capture_verified = True
            if args.dump_rom:
                capture_verified = dump_rom(transport, blocks)
            if transport.residue_warnings:
                print(f'Full-residue responses observed: {transport.residue_warnings}.')
            else:
                print('ROM read commands completed with consistent transfer status.')
            if not capture_verified:
                print('Full capture remains UNVERIFIED; diagnostic files retained for analysis.')
            print('No loader was uploaded; no flash was changed.')
        return 0
    except (usb.core.USBError,RuntimeError,ValueError,StopIteration,NotImplementedError) as error:
        print('Stopped:',error)
        print('If the bootloader stopped responding, reconnect while holding PLAY.')
        return 1

if __name__=='__main__':
    sys.exit(main())
