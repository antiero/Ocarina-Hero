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

from uc03 import BASE, LENGTH, ReaderCommands, cdb, parse_flash_identity, start_reader

class RAMHelperBOT(ReaderCommands, ReadOnlyBOT):
    def transfer(self, cdb, size, data_out):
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
        return result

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

if __name__=='__main__':
    try:
        sys.exit(main())
    except (usb.core.USBError,RuntimeError,ValueError,StopIteration,NotImplementedError,OSError) as error:
        print('Stopped:',error,flush=True)
        print('Unplug/replug holding PLAY to restart the original bootloader. No flash-programming commands are implemented.')
        sys.exit(1)
