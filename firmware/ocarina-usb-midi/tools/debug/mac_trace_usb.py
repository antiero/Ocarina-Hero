#!/usr/bin/env python3
"""Trace a bounded RAM USB takeover, then retrieve RAM via the restarted bootloader.

First verifies the mapped bootloader against the reviewed live capture and
tests recovery without SDK takeover. No flash erase, programming or boot-state
changes. --inspect-boot compares reads with the original bundled image only.
"""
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
import time
import usb.core
from mac_load_helper import BASE, cdb
from mac_run_probe import launch
from mac_startup_diagnostic import DiagnosticBOT
from mac_uboot_read import decode_mengli
from mac_usb_status import scan_usb

BOOT_BASE=0x03ff8000
BOOT_SHA256='79c486d8b1fde1ec4fefb95cefd259c74438b8d5d45f3a399dcfee9cf4366cb2'
RECOVERY_BOOT_SHA256='549f86f05ed054330dce2e3667ed8d93bdf166c6e15caeacc483bc5b380f7a09'
RECOVERY_BOOT_FILE='analysis/uc03-live-usbboot-549f86f05ed0.bin'
STAGES={1:'entry',2:'disconnected',3:'SDK configured',4:'SIE configured',
        5:'slave initialized',6:'polling',7:'polling completed',8:'restarting bootloader'}

class TraceBOT(DiagnosticBOT):
    def read_boot_block(self,offset,size):
        # Fixed, read-only candidate range; do not widen the RAM-write allowlist.
        if not (isinstance(offset,int) and isinstance(size,int)
                and 0<=offset and 0<size<=256 and offset+size<=4096):
            raise ValueError('Read outside fixed candidate bootloader range')
        self.tag=(self.tag+1)&0xffffffff
        command=cdb(b'\xfd\x07',BOOT_BASE+offset,size)
        cbw=struct.pack('<4sIIBBB',b'USBC',self.tag,size,0x80,0,16)+command
        if self.ep_out.write(cbw,timeout=5000)!=31:
            raise RuntimeError('Short boot image read command')
        data=bytes(self.ep_in.read(size,timeout=5000))
        csw=bytes(self.ep_in.read(13,timeout=5000))
        self.check_status(csw,self.tag,size,len(data),True)
        return data

    def read_boot_image(self):
        return b''.join(self.read_boot_block(offset,256) for offset in range(0,4096,256))

def boot_comparison(wire,expected):
    decoded=b''.join(decode_mengli(wire[i:i+256]) for i in range(0,len(wire),256))
    from mac_uboot_read import differing_ranges
    variants={}
    for label,data in (('wire',wire),('mengli_per_256',decoded)):
        ranges=differing_ranges(data,expected)
        variants[label]={'sha256':hashlib.sha256(data).hexdigest(),
            'matches_bundled_image':data==expected,
            'different_bytes':sum(end-start for start,end in ranges),
            'different_ranges_first16_end_exclusive':ranges[:16],
            'first64':data[:64].hex(' '),
            'unique_byte_values':len(set(data)),
            'identity_string_offsets':{s.decode():data.find(s) for s in
                (b'UBOOT1.00',b'UC03',b'RBC_ReadRam',b'UACDemo')}}
    return variants

def retain_boot_read(root,wire,label):
    directory=root/'diagnostics';directory.mkdir(exist_ok=True)
    stamp=datetime.now(timezone.utc).strftime('%Y%m%dT%H%M%S%fZ')
    path=directory/('boot-map-UNVERIFIED-'+stamp+'-'+label+'.bin')
    path.write_bytes(wire)
    return path

def inspect_boot(root,expected):
    """Acquisition only. No launch, RAM upload or persistent device commands."""
    report={'mode':'candidate-boot-map-capture','base':hex(BOOT_BASE),'size':4096,
        'status':'UNVERIFIED','no_code_uploaded':True,'flash_programmed':False,
        'bundled_image_sha256':hashlib.sha256(expected).hexdigest(),'passes':[]}
    passes=[]
    with TraceBOT() as transport:
        for number in (1,2):
            wire=transport.read_boot_image()
            path=retain_boot_read(root,wire,'pass'+str(number))
            passes.append(wire)
            report['passes'].append({'file':str(path),'comparisons':boot_comparison(wire,expected)})
            print('Candidate address capture saved:',path,flush=True)
        # Same address with a different transfer length helps test scrambling
        # or transfer-buffer artefacts without assuming the mapped address.
        short=transport.read_boot_block(0,64)
        short_path=retain_boot_read(root,short,'short64')
        report['short_read']={'file':str(short_path),'wire_first64':short.hex(' '),
            'matches_long_read_prefix':short==passes[1][:64],
            'decoded_matches_long_decoded_prefix':decode_mengli(short)==decode_mengli(passes[1][:256])[:64]}
    report['repeat_reads_identical']=passes[0]==passes[1]
    from mac_uboot_read import differing_ranges
    ranges=differing_ranges(*passes)
    report['repeat_different_bytes']=sum(end-start for start,end in ranges)
    report['repeat_different_ranges_end_exclusive']=ranges
    path=root/'diagnostics'/('boot-map-comparison-'+datetime.now(timezone.utc).strftime('%Y%m%dT%H%M%S%fZ')+'.json')
    path.write_text(json.dumps(report,indent=2)+'\n')
    print('Repeat reads identical:',report['repeat_reads_identical'],flush=True)
    for label,comparison in report['passes'][0]['comparisons'].items():
        print(label+':',json.dumps(comparison),flush=True)
    print('Short read matches long prefix:',report['short_read']['matches_long_read_prefix'],flush=True)
    print('Comparison report:',path,flush=True)
    print('Capture only. No code was uploaded or executed; no flash programming commands were sent.',flush=True)
    return 0

def validate_build(root,control,stop_after=0):
    build=root/'firmware/sdk-midi'/('build-usb-stage'+str(stop_after) if stop_after else ('build-boot-return' if control else 'build-usb-trace'))
    manifest=json.loads((build/'manifest.json').read_text())
    image=(build/'probe.bin').read_bytes()
    mode='ram-usb-stage' if stop_after else ('ram-boot-return' if control else 'ram-usb-trace')
    if (manifest.get('mode')!=mode or manifest.get('entry')!=BASE
        or manifest.get('size')!=len(image) or not 20<=len(image)<=0x5600
        or image[:2]!=bytes.fromhex('6000')
        or hashlib.sha256(image).hexdigest()!=manifest.get('sha256')):
        raise RuntimeError('Trace image/manifest mismatch: '+str(build))
    if stop_after and (control or manifest.get('trace_stop_after')!=stop_after):
        raise RuntimeError('Hardware checkpoint image mismatch')
    return manifest,image

def validated_recovery_boot(root):
    image=(root/RECOVERY_BOOT_FILE).read_bytes()
    if len(image)!=4096 or hashlib.sha256(image).hexdigest()!=RECOVERY_BOOT_SHA256:
        raise RuntimeError('Reviewed live bootloader capture hash mismatch; not running recovery')
    return image

def parse_trace(data,control,stop_after=0):
    if len(data)!=256: raise RuntimeError('Short trace mailbox')
    w=struct.unpack('<64I',data)
    if (w[0]!=0x4f435554 or w[1]!=1 or w[2]!=(100+stop_after if stop_after else int(not control))
        or w[3]!=8 or w[19]!=0xb007b007):
        raise RuntimeError('Missing/current-mode trace marker; mailbox is not a completed capture')
    report={'magic':hex(w[0]),'version':w[1],'mode':'recovery-control' if control else 'usb-takeover',
        'requested_stop_after':stop_after,
        'stage':STAGES[w[3]],'poll_iterations':w[4], 'bus_resets':w[5],
        'ep0_events':w[6],'ep0_handler_returns':w[7],
        'raw_interrupt_bits':{'usb':hex(w[8]),'tx':hex(w[9]),'rx':hex(w[10])},
        'enabled_interrupt_bits':{'usb':hex(w[11]),'tx':hex(w[12]),'rx':hex(w[13])},
        'last_csr0':hex(w[14]),'last_count0':w[15],
        'device_descriptor_calls':w[16],'configuration_descriptor_calls':w[17],
        'initialization_descriptor_calls':{'device':w[18],'configuration':w[25]},
        'usb_iocon_before':hex(w[20]),'usb_con_before':hex(w[21]),
        'usb_iocon_after':hex(w[22]),'usb_con_after':hex(w[23]),'usb_power_after':hex(w[24]),
        'interrupt_enable_after':{'usb':hex(w[26]),'tx':hex(w[27]),'rx':hex(w[28])},
        'first_usb_frame':w[30],'last_usb_frame':w[29],'usb_frame_changes':w[31],
        'ep0_recent_events':[],'capture_retrieved':True}
    count=min(w[6],8)
    for index in range(w[6]-count,w[6]):
        pos=32+(index&7)*4
        report['ep0_recent_events'].append({'number':index+1,'csr0':hex(w[pos]),
            'count0':w[pos+1],'dma_first8':struct.pack('<II',w[pos+2],w[pos+3]).hex(' ')})
    return report

def upload_and_launch(root,image,expected_boot):
    payload=b''.join(decode_mengli(image[i:i+512]) for i in range(0,len(image),512))
    with TraceBOT() as transport:
        before=transport.helper_command(cdb(b'\xfd\x07',BASE,64),size=64)
        vendor=(root/'isd/uc03loader.bin').read_bytes()[160:672]
        if before[:10]==decode_mengli(vendor)[:10]:
            raise RuntimeError('Vendor helper is still active: unplug/replug holding PLAY first')
        boot=transport.read_boot_image()
        if boot!=expected_boot:
            decoded=b''.join(decode_mengli(boot[i:i+256]) for i in range(0,4096,256))
            if decoded!=expected_boot:
                path=retain_boot_read(root,boot,'guard-mismatch')
                print('Unverified differing bytes retained:',path,flush=True)
                raise RuntimeError('Mapped bootloader differs from pinned image; no probe uploaded or executed')
        print('Mapped bootloader verified against all 4096 reviewed recovery-image bytes.',flush=True)
        transport.payload=payload
        for offset in range(0,len(payload),512):
            block=payload[offset:offset+512]
            command=bytearray(cdb(b'\xfb\x06',BASE+offset,len(block)))
            command[8]=0;command[9:11]=binascii.crc_hqx(block,0).to_bytes(2,'little')
            transport.helper_command(bytes(command),data_out=block)
            if transport.helper_command(cdb(b'\xfd\x07',BASE+offset,len(block)),size=len(block))!=block:
                raise RuntimeError('Trace RAM readback mismatch; not executed')
        print('All',len(image),'RAM bytes uploaded and verified.',flush=True)
        launch(transport)

def retrieve(control,observation,stop_after=0):
    timeout=30 if stop_after else 75
    print(f'Waiting up to {timeout} seconds for automatic bootloader recovery; leave USB connected.',flush=True)
    deadline=time.monotonic()+timeout
    last_error=None
    while time.monotonic()<deadline:
        devices=scan_usb()
        for d in devices:
            if (d['vid'],d['pid'])==(0x0f0d,0x0303) and (1,3) in [tuple(i) for i in d['interfaces']]:
                if not observation['midi_interface_seen']:
                    print('MIDI Streaming interface observed during capture.',flush=True)
                observation['midi_interface_seen']=True
        if any((d['vid'],d['pid'])==(0x4c4a,0x3435) for d in devices):
            try:
                with TraceBOT() as transport:
                    first=transport.read_mailbox();second=transport.read_mailbox()
                    if first!=second:raise RuntimeError('Trace changed between reads')
                    return parse_trace(first,control,stop_after)
            except (usb.core.USBError,RuntimeError,ValueError,StopIteration,OSError) as error:
                last_error=str(error)
        time.sleep(0.5)
    raise RuntimeError('Automatic bootloader/report recovery did not complete'+(': '+last_error if last_error else ''))

def main():
    parser=argparse.ArgumentParser(description=__doc__)
    modes=parser.add_mutually_exclusive_group()
    modes.add_argument('--run',action='store_true')
    modes.add_argument('--inspect-boot',action='store_true',help='Capture candidate mapped address twice, compare and stop; no upload or execution')
    modes.add_argument('--bisect-hardware',action='store_true',help='Recovery control, then SIE setup, endpoint setup and short ISR trial; stop on first recovery failure')
    args=parser.parse_args()
    if not (args.run or args.inspect_boot or args.bisect_hardware):parser.print_help();return 0
    root=Path(__file__).resolve().parents[2]
    boot=(root/'isd/usbboot.bin').read_bytes()
    if len(boot)!=4096 or hashlib.sha256(boot).hexdigest()!=BOOT_SHA256:
        raise RuntimeError('Bundled boot image hash mismatch')
    if args.inspect_boot:return inspect_boot(root,boot)
    boot=validated_recovery_boot(root)
    checkpoints=[(True,0),(False,4),(False,6),(False,7)] if args.bisect_hardware else [(True,0),(False,0)]
    builds=[validate_build(root,control,stop_after) for control,stop_after in checkpoints]
    report={'flash_programmed':False,'bootloader_sha256':RECOVERY_BOOT_SHA256,
        'recovery_image':RECOVERY_BOOT_FILE,'trials':[]}
    for (control,stop_after),(manifest,image) in zip(checkpoints,builds):
        label={4:'SIE hardware initialization',6:'slave, DMA and interrupt setup',7:'short USB ISR polling'}.get(stop_after,'bounded SDK USB capture')
        print(('Bootloader recovery control.' if control else 'USB checkpoint: '+label+'.'),flush=True)
        print('Test build ID:',manifest['sha256'][:12],flush=True)
        trial={'image_sha256':manifest['sha256'],'midi_interface_seen':False,'requested_stop_after':stop_after}
        report['trials'].append(trial)
        try:
            upload_and_launch(root,image,boot)
            trial.update(retrieve(control,trial,stop_after))
            print(json.dumps(trial,indent=2),flush=True)
        except (usb.core.USBError,RuntimeError,ValueError,StopIteration,NotImplementedError,OSError,subprocess.TimeoutExpired) as error:
            trial['error']=str(error)
            print('Stopped:',error,flush=True)
            break
    path=root/'diagnostics'/('usb-trace-'+datetime.now(timezone.utc).strftime('%Y%m%dT%H%M%S%fZ')+'.json')
    path.parent.mkdir(exist_ok=True);path.write_text(json.dumps(report,indent=2)+'\n')
    print('Report saved:',path,flush=True)
    print('No flash programming commands were sent. Unplug/replug holding PLAY if recovery failed.',flush=True)
    return 0 if len(report['trials'])==len(checkpoints) and all(t.get('capture_retrieved') for t in report['trials']) else 2

if __name__=='__main__':
    try:sys.exit(main())
    except (RuntimeError,ValueError,OSError) as error:
        print('Stopped before test:',error,flush=True);sys.exit(1)
