#!/usr/bin/env python3
"""Upload the existing vendor UC03 helper to RAM; query flash ID. No flash writes."""
import argparse
import binascii
import hashlib
import json
from datetime import datetime, timezone
from pathlib import Path
import struct
import sys
from mac_uboot_read import ReadOnlyBOT, decode_mengli
import usb.core

BASE = 0x101600  # Matches Windows isd_download -boot, and helper's ROM-call relocations.
LENGTH = 22016
PAYLOAD_SHA256 = '2d12e887096c6e77a5e245b509476c159b78004c1bd4d8ca3108d0816c2a4383'

class RAMHelperBOT(ReadOnlyBOT):
    def helper_command(self, cdb, size=0, data_out=None):
        op = cdb[:2]
        address = int.from_bytes(cdb[2:6], 'big')
        # These are the only additional commands this script permits.
        memory = op in (b'\xfb\x06', b'\xfd\x07')
        if memory:
            count = int.from_bytes(cdb[6:8],'big')
            if not (BASE <= address < BASE+LENGTH and address+count <= BASE+LENGTH and 0<count<=512):
                raise ValueError('RAM command outside helper image')
            if op == b'\xfb\x06':
                if data_out != self.payload[address-BASE:address-BASE+count] or size:
                    raise ValueError('RAM write differs from pinned vendor helper')
            elif data_out is not None or size != count:
                raise ValueError('Invalid RAM read')
        elif op == b'\xfd\x05':
            count = int.from_bytes(cdb[6:8],'big')
            if not getattr(self,'helper_ready',False) or data_out is not None or size!=count or not (0<count<=128 and 0<=address and address+count<=0x80000) or cdb[8:]!=b'\xff'*8:
                raise ValueError('Flash read outside validated device bounds')
        elif op == b'\xfb\x08':
            if cdb != b'\xfb\x08'+BASE.to_bytes(4,'big')+b'\x00\x81'+b'\xff'*8 or size!=16 or data_out is not None:
                raise ValueError('Only the helper entry and SPI-NOR/div8 argument are permitted')
        elif op in (b'\xfc\x0a', b'\xfc\x0b'):
            if cdb != op+b'\xff'*14 or size!=16 or data_out is not None:
                raise ValueError('Invalid flash identity query')
        else:
            raise ValueError('Command not permitted; flash programming is not implemented')
        if len(cdb)!=16:
            raise ValueError('Invalid CDB size')
        count = len(data_out) if data_out is not None else size
        self.tag = (self.tag+1)&0xffffffff
        cbw = struct.pack('<4sIIBBB',b'USBC',self.tag,count,0 if data_out is not None else 0x80,0,16)+cdb
        if self.ep_out.write(cbw,timeout=5000)!=31:
            raise RuntimeError('Short command write')
        if data_out is not None:
            if self.ep_out.write(data_out,timeout=5000)!=len(data_out):
                raise RuntimeError('Short helper RAM write')
            result=b''
        else:
            result=bytes(self.ep_in.read(size,timeout=5000))
        csw=bytes(self.ep_in.read(13,timeout=5000))
        self.check_status(csw,self.tag,count,len(data_out) if data_out is not None else len(result),True)
        if not memory and op != b'\xfd\x05' and result[:2]!=op:
            raise RuntimeError('Unexpected helper response: '+result.hex(' '))
        return result

def cdb(op,address,count):
    return op+address.to_bytes(4,'big')+count.to_bytes(2,'big')+b'\xff'*8

def parse_flash_identity(online, ident):
    if len(online)!=16 or len(ident)!=16 or online[:2]!=b'\xfc\x0a' or ident[:2]!=b'\xfc\x0b':
        raise RuntimeError('Malformed flash identity response')
    # Exact pinned vendor helper: 0x102644..0x102656 writes only response
    # bytes 2,3,4 from ID bits 31..8. Byte 5 is uninitialised, NOT density.
    # FC0A supplies all four ID bytes at offsets 4..7, little endian.
    online_id=int.from_bytes(online[4:8],'little')
    defined_id_prefix=ident[2:5]
    expected_prefix=(online_id >> 8).to_bytes(3,'big')
    if online[2]!=3 or online_id!=0x856013 or defined_id_prefix!=expected_prefix:
        raise RuntimeError(f'Flash identity mismatch: type={online[2]:02x}, online={online_id:08x}, FC0B defined prefix={defined_id_prefix.hex()}')
    return online_id

def backup_flash(transport, root):
    directory=root/'captures'
    directory.mkdir(exist_ok=True)
    stamp=datetime.now(timezone.utc).strftime('%Y%m%dT%H%M%S%fZ')
    buffers=[]; paths=[]
    for number in (1,2):
        path=directory/f'uc03-flash-UNVERIFIED-{stamp}-pass{number}.bin'
        output=bytearray()
        with path.open('xb') as handle:
            for address in range(0,0x80000,128):
                block=transport.helper_command(cdb(b'\xfd\x05',address,128),size=128)
                handle.write(block); output.extend(block)
                if (address+128)%0x10000==0:
                    print(f'Flash backup pass {number}/2: {address+128}/524288 bytes',flush=True)
        paths.append(str(path)); buffers.append(bytes(output))
        print('Capture saved:',path,flush=True)
    consistent=buffers[0]==buffers[1]
    plausible=len(set(buffers[0]))>=16 and len(set(buffers[0][:512]))>1
    metadata={'status':('VERIFIED_TWO_PASS_BACKUP' if plausible else 'UNVERIFIED_EMPTY_OR_LOW_VARIETY') if consistent else 'UNVERIFIED_MISMATCH',
        'content_plausible':plausible,
        'flash_id':'856013','size':0x80000,'files':paths,
        'sha256':[hashlib.sha256(b).hexdigest() for b in buffers],
        'different_bytes':sum(a!=b for a,b in zip(*buffers)),
        'note':'Raw flash bytes; not a vendor update package. Existing device content, not necessarily stock firmware.'}
    manifest=directory/f'uc03-flash-backup-{stamp}.json'
    with manifest.open('x') as handle:
        json.dump(metadata,handle,indent=2); handle.write('\n')
    print('Backup manifest:',manifest,flush=True)
    print('Backup status:',metadata['status'],flush=True)
    print('SHA256 pass 1:',metadata['sha256'][0],flush=True)
    if not consistent or not plausible:
        raise RuntimeError('Flash backup failed consistency/content checks; files retained for inspection')

def main():
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--load-helper',action='store_true',help='Upload and execute the pinned vendor helper in RAM, then query flash ID; no firmware programming')
    parser.add_argument('--backup-flash',action='store_true',help='After helper identification, read all 512 KiB twice and retain both captures; no flash writes')
    args=parser.parse_args()
    if not args.load_helper:
        parser.print_help()
        return 0
    with RAMHelperBOT() as transport:
        start_reader(transport, Path(__file__).resolve().parents[1])
        if args.backup_flash:
            backup_flash(transport,Path(__file__).resolve().parents[1])
    return 0

def start_reader(transport, root):
    container=(root/'isd/uc03loader.bin').read_bytes()
    payload=container[160:]
    if len(container)!=22176 or len(payload)!=LENGTH or hashlib.sha256(payload).hexdigest()!=PAYLOAD_SHA256:
        raise RuntimeError('Vendor helper does not match the inspected payload')
    # Confirm startup and the relocated memcpy call before touching the device.
    clear=decode_mengli(payload[:512])
    if clear[:10]!=bytes.fromhex('d8 e8 07 00 c0 ff 00 80 10 00'):
        raise RuntimeError('Helper startup mismatch')
    if clear[0x42:0x46]!=bytes.fromhex('b8 ea 8b 73'):
        raise RuntimeError('Helper ROM-call relocation mismatch')
    print('Vendor helper verified:',LENGTH,'bytes; RAM entry',hex(BASE),flush=True)
    print('RAM upload, flash identity and optional backup reads only. Start after unplug/replug holding PLAY.',flush=True)
    before=transport.helper_command(cdb(b'\xfd\x07',BASE,64),size=64)
    if before[:10]==clear[:10]:
        raise RuntimeError('Reader already running. Reconnect holding PLAY.')
    transport.payload=payload
    for offset in range(0,len(payload),512):
        block=payload[offset:offset+512]
        command=bytearray(cdb(b'\xfb\x06',BASE+offset,len(block)))
        command[8]=0
        command[9:11]=binascii.crc_hqx(block,0).to_bytes(2,'little')
        transport.helper_command(bytes(command),data_out=block)
        # Bootloader decrypts uploads, encrypts reads, then restores RAM.
        back=transport.helper_command(cdb(b'\xfd\x07',BASE+offset,len(block)),size=len(block))
        if back!=block:
            raise RuntimeError(f'Encrypted helper readback mismatch at {BASE+offset:#x}; helper was NOT executed')
        if (offset+len(block))%4096==0 or offset+len(block)==len(payload):
            print('RAM uploaded and readback verified:',offset+len(block),'/',len(payload),flush=True)
    print('Executing vendor helper in RAM (SPI NOR, divider 8)...',flush=True)
    transport.helper_command(b'\xfb\x08'+BASE.to_bytes(4,'big')+b'\x00\x81'+b'\xff'*8,size=16)
    online=transport.helper_command(b'\xfc\x0a'+b'\xff'*14,size=16)
    ident=transport.helper_command(b'\xfc\x0b'+b'\xff'*14,size=16)
    print('Online response:',online.hex(' '),flush=True)
    print('Flash ID response:',ident.hex(' '),flush=True)
    flash_id=parse_flash_identity(online,ident)
    print(f'Flash ID: {flash_id:06x}',flush=True)
    if flash_id!=0x856013:
        raise RuntimeError('Unexpected flash ID; no further commands sent')
    # Repeat the authoritative query; reserved/uninitialised bytes may differ.
    online_repeat=transport.helper_command(b'\xfc\x0a'+b'\xff'*14,size=16)
    if parse_flash_identity(online_repeat,ident)!=flash_id:
        raise RuntimeError('Authoritative flash ID changed between queries')
    print('Flash ID confirmed by repeated FC0A and defined FC0B bytes.',flush=True)
    transport.helper_ready=True
    print('Native Mac RAM helper and flash identification confirmed.',flush=True)

if __name__=='__main__':
    try:
        sys.exit(main())
    except (usb.core.USBError,RuntimeError,ValueError,StopIteration,NotImplementedError,OSError) as error:
        print('Stopped:',error,flush=True)
        print('Unplug/replug holding PLAY to restart the original bootloader. No flash-programming commands are implemented.')
        sys.exit(1)
