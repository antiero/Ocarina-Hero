#!/usr/bin/env python3
"""Run the SDK enumeration probe from RAM. No firmware flash writes."""
import argparse
import binascii
import hashlib
import json
from pathlib import Path
import sys
import subprocess
import time
import usb.core
import usb.util
from mac_usb_status import scan_usb
from mac_load_helper import RAMHelperBOT, BASE, cdb
from mac_uboot_read import decode_mengli

def validated_probe(root):
    build=root/'sdk-midi/build-ram'
    if not build.exists():
        build=root/'firmware/sdk-midi/build-ram'
    manifest=json.loads((build/'manifest.json').read_text())
    image=(build/'probe.bin').read_bytes()
    if manifest.get('mode')!='ram' or manifest.get('entry')!=BASE or manifest.get('size')!=len(image) or not 256<=len(image)<=0x5600 or image[:2]!=bytes.fromhex('60 00'):
        raise RuntimeError('Not the expected RAM-linked probe')
    if hashlib.sha256(image).hexdigest()!=manifest.get('sha256'):
        raise RuntimeError('Probe hash differs from build manifest')
    return image

def launch(transport):
    # Unlike the vendor helper, the probe takes over USB and never returns.
    # A disconnect/timeout after the complete launch CBW is expected but is
    # not proof of execution. Only a new MIDI descriptor verifies that.
    transport.tag=(transport.tag+1)&0xffffffff
    import struct
    command=b'\xfb\x08'+BASE.to_bytes(4,'big')+b'\x00\x81'+b'\xff'*8
    cbw=struct.pack('<4sIIBBB',b'USBC',transport.tag,16,0x80,0,16)+command
    if transport.ep_out.write(cbw,timeout=5000)!=31:
        raise RuntimeError('Probe launch command was not fully sent')
    print('Launch command sent; waiting for the probe to replace the bootloader USB device...',flush=True)
    try:
        reply=bytes(transport.ep_in.read(16,timeout=5000))
        print('Unexpected return data:',reply.hex(' '),flush=True)
        print('Probe execution is not confirmed.',flush=True)
    except usb.core.USBError as error:
        # Errors other than removal/timeout are reported too, never labelled success.
        print('Original USB transfer ended:',error,flush=True)


def wait_for_midi():
    print('Observing macOS USB registry for up to 15 seconds...',flush=True)
    deadline=time.monotonic()+15
    while time.monotonic()<deadline:
        try:
            for device in scan_usb():
                if (device['vid'],device['pid'])!=(0x0f0d,0x0303):continue
                interfaces=[tuple(i) for i in device['interfaces']]
                print('HORI VID/PID device interfaces:',interfaces,flush=True)
                if (1,3) in interfaces:
                    print('SUCCESS: Ocarina USB-MIDI Streaming interface enumerated and ready!',flush=True)
                    return True
        except (RuntimeError,ValueError,subprocess.TimeoutExpired) as error:
            print('USB registry check failed:',error,flush=True)
            return False
        time.sleep(0.5)
    print('No MIDI Streaming interface detected within the observation window.',flush=True)
    return False


def main():
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--run',action='store_true',help='Upload/readback-check the RAM probe, execute it and look for MIDI enumeration')
    args=parser.parse_args()
    if not args.run:
        parser.print_help();return 0
    root=Path(__file__).resolve().parents[1]
    return run_image(root, validated_probe(root))

def run_image(root, image):
    payload=b''.join(decode_mengli(image[i:i+512]) for i in range(0,len(image),512))
    print('RAM probe build ID:',hashlib.sha256(image).hexdigest()[:12],flush=True)
    print('RAM probe:',len(image),'bytes; entry',hex(BASE),flush=True)
    print('Use a fresh PLAY bootloader, then RELEASE PLAY before running this test.',flush=True)
    print('Temporary RAM code only; unplugging restores the existing firmware.',flush=True)
    with RAMHelperBOT() as transport:
        transport.payload=payload
        # Detect the already-running helper from the preceding backup, before
        # overwriting anything. Its read/write commands omit ROM scrambling.
        before=transport.helper_command(cdb(b'\xfd\x07',BASE,64),size=64)
        loader_path=root/'isd/uc03loader.bin'
        if loader_path.exists():
            vendor=loader_path.read_bytes()[160:672]
            if before[:10]==decode_mengli(vendor)[:10]:
                raise RuntimeError('Vendor RAM helper is still active. Unplug/replug holding PLAY, release PLAY, and retry')
        for offset in range(0,len(payload),512):
            block=payload[offset:offset+512]
            command=bytearray(cdb(b'\xfb\x06',BASE+offset,len(block)))
            command[8]=0
            command[9:11]=binascii.crc_hqx(block,0).to_bytes(2,'little')
            transport.helper_command(bytes(command),data_out=block)
            back=transport.helper_command(cdb(b'\xfd\x07',BASE+offset,len(block)),size=len(block))
            if back!=block:
                raise RuntimeError(f'RAM probe readback mismatch at {BASE+offset:#x}; not executed')
            if (offset+len(block))%4096==0 or offset+len(block)==len(payload):
                print('RAM probe uploaded and verified:',offset+len(block),'/',len(payload),flush=True)
        launch(transport)
    success=wait_for_midi()
    print('To finish the test, unplug/replug the Ocarina. Hold PLAY if you need the bootloader.',flush=True)
    return 0 if success else 2

if __name__=='__main__':
    try:
        sys.exit(main())
    except (usb.core.USBError,RuntimeError,ValueError,StopIteration,NotImplementedError,OSError) as error:
        print('Stopped:',error,flush=True)
        print('Unplug/replug holding PLAY to restore the original bootloader. Flash firmware was not programmed.')
        sys.exit(1)
