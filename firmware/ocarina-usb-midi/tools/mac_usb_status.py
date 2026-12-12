#!/usr/bin/env python3
"""Observe Ocarina USB descriptors and recent kernel USB logs. No USB commands."""
from datetime import datetime, timezone
import json
from pathlib import Path
import plistlib
import subprocess

TARGETS={(0x0f0d,0x0303),(0x4c4a,0x3435)}

def walk(node):
    if isinstance(node,dict):
        yield node
        for child in node.get('IORegistryEntryChildren',[]):
            yield from walk(child)
    elif isinstance(node,list):
        for child in node:yield from walk(child)

def scan_usb():
    result=subprocess.run(['/usr/sbin/ioreg','-a','-r','-c','IOUSBHostDevice','-l','-w0'],capture_output=True,timeout=3)
    if result.returncode:
        raise RuntimeError(result.stderr.decode(errors='replace').strip())
    if not result.stdout.strip():return []
    roots=plistlib.loads(result.stdout)
    devices=[]
    for node in walk(roots):
        vendor,product=node.get('idVendor'),node.get('idProduct')
        if (vendor,product) not in TARGETS or 'USB Product Name' not in node:continue
        interfaces=set()
        for child in walk(node):
            if 'bInterfaceClass' in child and 'bInterfaceSubClass' in child:
                interfaces.add((child['bInterfaceClass'],child['bInterfaceSubClass']))
        # Some devices expose only the configuration descriptor at this node.
        for key,value in node.items():
            if isinstance(value,bytes) and 'configuration' in key.lower() and 'descriptor' in key.lower():
                offset=0
                while offset+2<=len(value):
                    length=value[offset]
                    if length<2 or offset+length>len(value):break
                    if value[offset+1]==4 and length>=9:interfaces.add((value[offset+5],value[offset+6]))
                    offset+=length
        item={'name':node.get('USB Product Name'),'vid':vendor,'pid':product,'interfaces':sorted(interfaces)}
        if item not in devices:devices.append(item)
    return devices

def main():
    root=Path(__file__).resolve().parents[1]
    directory=root/'diagnostics';directory.mkdir(exist_ok=True)
    stamp=datetime.now(timezone.utc).strftime('%Y%m%dT%H%M%S%fZ')
    report={}
    try:
        report['devices']=scan_usb()
        print('Ocarina/bootloader devices:',json.dumps(report['devices']),flush=True)
    except (RuntimeError,subprocess.TimeoutExpired,ValueError) as error:
        report['device_error']=str(error);print('USB inventory unavailable:',error,flush=True)
    predicate='process == "kernel" AND (eventMessage CONTAINS[c] "usb")'
    try:
        result=subprocess.run(['/usr/bin/log','show','--last','5m','--style','compact','--predicate',predicate],capture_output=True,text=True,timeout=10)
        report['log_returncode']=result.returncode
        report['log_error']=result.stderr.strip()
        log_path=directory/f'usb-kernel-{stamp}.txt'
        log_path.write_text(result.stdout+'\n'+result.stderr)
        report['kernel_log']=str(log_path)
        print('Recent USB kernel log (last 50 lines):',flush=True)
        print('\n'.join(result.stdout.splitlines()[-50:]) or result.stderr.strip() or '(no entries)',flush=True)
    except subprocess.TimeoutExpired:
        report['log_error']='Log query timed out after 10 seconds'
        print(report['log_error'],flush=True)
    path=directory/f'usb-status-{stamp}.json'
    path.write_text(json.dumps(report,indent=2)+'\n')
    print('Status report:',path,flush=True)
    print('No device writes or firmware operations were performed.',flush=True)

if __name__=='__main__':main()
