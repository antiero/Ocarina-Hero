#!/usr/bin/env python3
"""Run a returning RAM diagnostic over the existing bootloader USB connection."""
import sys as _s, pathlib as _p; _s.path.insert(0, str(_p.Path(__file__).resolve().parents[1]))
import argparse
import binascii
from datetime import datetime, timezone
import hashlib
import json
from pathlib import Path
import struct
import subprocess
import sys
import usb.core
from mac_load_helper import RAMHelperBOT, BASE, cdb
from mac_uboot_read import decode_mengli

class DiagnosticBOT(RAMHelperBOT):
    def read_mailbox(self):
        size=256
        command=cdb(b'\xfd\x07',0x108800,size)
        self.tag=(self.tag+1)&0xffffffff
        cbw=struct.pack('<4sIIBBB',b'USBC',self.tag,size,0x80,0,16)+command
        if self.ep_out.write(cbw,timeout=5000)!=31:raise RuntimeError('Short mailbox command write')
        data=bytes(self.ep_in.read(size,timeout=5000))
        csw=bytes(self.ep_in.read(13,timeout=5000))
        self.check_status(csw,self.tag,size,len(data),True)
        return decode_mengli(data)

def validate_report(data,level=3):
    if len(data)!=256:raise RuntimeError('Short diagnostic report')
    words=struct.unpack('<64I',data)
    expected=7
    for i in range(32):expected=((expected<<5)^(expected>>2)^i)&0xffffffff
    report={'magic':hex(words[0]),'stage':words[5],'arithmetic':hex(words[6]),
        'expected_arithmetic':hex(expected),'ram_pointer':hex(words[7]),
        'config_size':words[48],'device_descriptor':data[32:50].hex(' '),
        'config_descriptor':data[64:165].hex(' ')}
    report['level']=level
    report['passed']=(words[0]==0x4f434452 and words[5]==level+1 and words[6]==expected)
    if level>=2:
        report['passed'] &= (words[48]==101 and data[32:34]==bytes([18,1])
            and data[40:44]==bytes.fromhex('0d0f0303') and data[64:68]==bytes([9,2,101,0]))
    if level>=3:
        report['passed'] &= 0x106c00<=words[7]<0x108800
    return report

def main():
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--run',action='store_true')
    parser.add_argument('--ping',action='store_true',help='Use the 20-byte assembly-only marker and return test')
    parser.add_argument('--level',type=int,choices=[1,2,3,4,5,6,7],default=3)
    parser.add_argument('--bisect-sdk',action='store_true',help='Test large image, USB variable setup, setup engine and full SDK configuration')
    parser.add_argument('--bisect',action='store_true',help='Run all three returning C diagnostics in order, stopping at the first failure')
    args=parser.parse_args()
    if args.bisect or args.bisect_sdk:
        for level in ((4,5,6,7) if args.bisect_sdk else (1,2,3)):
            print('=== Startup diagnostic level',level,'===',flush=True)
            result=subprocess.run([sys.executable,__file__,'--run','--level',str(level)])
            if result.returncode:
                print('Stopped at level',level,flush=True);return result.returncode
        print('All selected diagnostic levels passed.',flush=True);return 0
    if not args.run:parser.print_help();return 0
    root=Path(__file__).resolve().parents[2]
    build=root/('firmware/sdk-midi/build-ping' if args.ping else 'firmware/sdk-midi/build-diagnostic'+str(args.level))
    manifest=json.loads((build/'manifest.json').read_text());image=(build/'probe.bin').read_bytes()
    if manifest.get('mode')!=('ram-ping' if args.ping else 'ram-diagnostic') or manifest.get('entry')!=BASE or manifest.get('size')!=len(image) or not 20<=len(image)<=0x5600 or hashlib.sha256(image).hexdigest()!=manifest.get('sha256'):
        raise RuntimeError('Diagnostic image/manifest mismatch')
    print('Test build ID:',manifest['sha256'][:12],flush=True)
    payload=b''.join(decode_mengli(image[i:i+512]) for i in range(0,len(image),512))
    labels={1:'C startup and arithmetic',2:'ROM calls and descriptors',3:'ROM memory clear',4:'large-image control',5:'SDK USB variable initialization',6:'SDK setup-engine initialization',7:'full SDK configuration'}
    print('Returning diagnostic:',('assembly ping' if args.ping else labels[args.level]),len(image),'bytes. No USB takeover or flash programming.',flush=True)
    with DiagnosticBOT() as transport:
        transport.payload=payload
        before=transport.helper_command(cdb(b'\xfd\x07',BASE,64),size=64)
        vendor=(root/'isd/uc03loader.bin').read_bytes()[160:672]
        if before[:10]==decode_mengli(vendor)[:10]:raise RuntimeError('Vendor helper is still active: power-cycle into PLAY bootloader first')
        for offset in range(0,len(payload),512):
            block=payload[offset:offset+512]
            command=bytearray(cdb(b'\xfb\x06',BASE+offset,len(block)))
            command[8]=0;command[9:11]=binascii.crc_hqx(block,0).to_bytes(2,'little')
            transport.helper_command(bytes(command),data_out=block)
            if transport.helper_command(cdb(b'\xfd\x07',BASE+offset,len(block)),size=len(block))!=block:raise RuntimeError('Diagnostic readback mismatch; not executed')
        print('Diagnostic upload verified. Calling assembly marker...' if args.ping else 'Diagnostic upload verified. Calling '+labels[args.level]+'...',flush=True)
        transport.helper_command(b'\xfb\x08'+BASE.to_bytes(4,'big')+b'\x00\x81'+b'\xff'*8,size=16)
        print('Diagnostic returned to the working bootloader.',flush=True)
        first=transport.read_mailbox();second=transport.read_mailbox()
        if first!=second:raise RuntimeError('Diagnostic mailbox changed between reads')
        if args.ping:
            words=struct.unpack('<64I',first)
            report={'mode':'assembly-ping','magic':hex(words[0]),'stage':words[5],
                'passed':words[0]==0x4f434452 and words[5]==1}
        else:
            report=validate_report(first,args.level)
    report['image_sha256']=manifest['sha256']
    path=root/'diagnostics'/('startup-'+datetime.now(timezone.utc).strftime('%Y%m%dT%H%M%S%fZ')+'.json')
    path.parent.mkdir(exist_ok=True);path.write_text(json.dumps(report,indent=2)+'\n')
    print(json.dumps(report,indent=2),flush=True)
    print('Report saved:',path,flush=True)
    passed_message='PASS: assembly code executed and returned through bootloader USB.' if args.ping else 'PASS: returning C diagnostic level '+str(args.level)
    print(passed_message if report['passed'] else 'Diagnostic failed; inspect report before USB changes.',flush=True)
    return 0 if report['passed'] else 2

if __name__=='__main__':
    try:sys.exit(main())
    except (usb.core.USBError,RuntimeError,ValueError,StopIteration,NotImplementedError,OSError) as error:
        print('Stopped:',error,flush=True)
        print('No flash programming commands were sent. If needed, unplug/replug holding PLAY.')
        sys.exit(1)
