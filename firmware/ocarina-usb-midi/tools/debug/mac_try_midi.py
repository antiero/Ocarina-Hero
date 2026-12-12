#!/usr/bin/env python3
"""Run full SDK preflight, then the RAM-only USB enumeration probe."""
import sys as _s, pathlib as _p; _s.path.insert(0, str(_p.Path(__file__).resolve().parents[1]))
import argparse
import hashlib
import json
from pathlib import Path
import subprocess
import sys

def main():
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--run',action='store_true')
    args=parser.parse_args()
    if not args.run:parser.print_help();return 0
    root=Path(__file__).resolve().parents[2]
    for directory in ['build-diagnostic7','build-ram']:
        folder=root/'firmware/sdk-midi'/directory
        manifest=json.loads((folder/'manifest.json').read_text())
        image=(folder/'probe.bin').read_bytes()
        if hashlib.sha256(image).hexdigest()!=manifest['sha256']:raise RuntimeError('Image hash mismatch: '+directory)
        print(directory,'build ID:',manifest['sha256'][:12],flush=True)
    print('Phase 1: returning full-SDK preflight. No flash programming.',flush=True)
    result=subprocess.run([sys.executable,str(root/'tools/mac_startup_diagnostic.py'),'--run','--level','7'],timeout=45)
    if result.returncode:
        print('Preflight did not pass; USB takeover was NOT attempted.',flush=True)
        return result.returncode
    print('Phase 2: RAM-only USB enumeration test. The original USB device will disconnect.',flush=True)
    result=subprocess.run([sys.executable,str(root/'tools/mac_run_probe.py'),'--run'],timeout=45)
    print('Test finished. Unplug/replug restores the existing firmware.',flush=True)
    return result.returncode

if __name__=='__main__':
    try:sys.exit(main())
    except (RuntimeError,OSError,ValueError,subprocess.TimeoutExpired) as error:
        print('Stopped:',error,flush=True)
        print('No flash programming is implemented. Unplug/replug holding PLAY if bootloader recovery is needed.')
        sys.exit(1)
