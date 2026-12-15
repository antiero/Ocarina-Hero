"""Capture only Ocarina audio. Requires the write-free live-audio RAM variant."""
import argparse
import json
from pathlib import Path
import time
import numpy as np
import rtmidi
import sounddevice as sd

HEADER = [240,125,79,72,3]
BELL = [85,28,65,1,9,0,9,12,4,0,24,50]


def trace(mode,seconds,folder,live=False,fmt='float32', installed=False, active_seconds=0):
    incoming,out=rtmidi.MidiIn(queue_size_limit=8192),rtmidi.MidiOut()
    for port in incoming,out:
        ids=[i for i,p in enumerate(port.get_ports()) if "Ocarina USB-MIDI" in p]
        if len(ids)!=1:
            raise RuntimeError('Connect one Ocarina')
        port.open_port(ids[0])
    incoming.ignore_types(sysex=False)
    def cc(k,v):
        out.send_message([191,k,v])
    def state(command):
        out.send_message(HEADER+command+[247])
        until=time.monotonic()+1
        while time.monotonic()<until:
            item=incoming.get_message()
            if item and item[0][:6]==HEADER+[3]:
                if not installed and item[0][18:]!=[10,3,247]:
                    raise RuntimeError('Expected temporary USB synth with both outputs enabled')
                return item[0][6:18]
            time.sleep(.002)
        raise RuntimeError('No RAM reply')
    state([0,0,0])
    if installed and not live:
        raise ValueError("Installed capture requires live playing")
    if (state([0,0,0]) if installed else state([4]+BELL))!=BELL:
        raise RuntimeError('Patch mismatch')
    folder.mkdir(exist_ok=True,parents=True)
    stem=folder/f"{time.time_ns()}-{mode}-{'live' if live else 'auto'}"
    print(stem,flush=True)
    stats={}
    peak=bad=notes=offs=over=active=0
    with sd.InputStream(device='Ocarina USB-MIDI',channels=1,samplerate=32000,dtype=fmt) as stream, \
         stem.with_suffix('.pcm').open('xb',buffering=0) as raw, \
         stem.with_suffix('.jsonl').open('x',buffering=1) as log:
        try:
            if not installed:
                cc(113,mode)
                cc(105,127)
            if not live:
                cc(112,1)
            for block in range(seconds*10):
                # Renew the device's three-minute watchdog before it expires.
                if not live and block and block % 1200 == 0:
                    cc(112,1)
                data,x=stream.read(3200)
                a=(np.rint(data[:,0]*32768) if fmt=='float32' else data[:,0]).astype(np.int32)
                raw.write(a.astype('<i2').tobytes())
                over+=int(x)
                m=int(abs(a).max())
                peak=max(peak,m)
                active+=int(m>100)
                count=int((abs(a)>6000).sum())
                bad+=count
                events=[]
                while item:=incoming.get_message():
                    msg=item[0]
                    if msg[0]==191:
                        stats[msg[1]]=msg[2]
                    else:
                        events.append(msg)
                        notes+=int(msg[0]==144)
                        offs+=int(msg[0]==128)
                row=dict(block=block,peak=m,bad=count,over=int(x),events=events,cc=stats)
                print(json.dumps(row),file=log)
                if count or block%100==9 or block==seconds*10-1:
                    print(mode,block+1,peak,bad,over,notes,offs,active,stats,flush=True)
                if active_seconds and active >= active_seconds*10:
                    break
                if not installed and block==9 and stats.get(113)!=mode:
                    raise RuntimeError('Missing diagnostic firmware acknowledgement')
        finally:
            if not installed:
                cc(112,0)
                cc(105,0)
                cc(113,3)
    incoming.close_port()
    out.close_port()
    return not (active < active_seconds*10 or bad or over or not notes or not active or (not installed and any(stats.get(k,1) for k in (110,111,116,108))))


if __name__=='__main__':
    p=argparse.ArgumentParser()
    p.add_argument('folder',type=Path)
    p.add_argument('seconds',type=int,choices=range(2,601))
    p.add_argument('modes',nargs='+',type=int,choices=range(4))
    p.add_argument('--live',action='store_true')
    p.add_argument('--active-seconds',type=int,default=0)
    p.add_argument('--installed',action='store_true')
    p.add_argument('--int16',action='store_true')
    args=p.parse_args()
    results=[trace(m,args.seconds,args.folder,args.live,'int16' if args.int16 else 'float32',args.installed,args.active_seconds) for m in args.modes]
    if not all(results):
        raise SystemExit('Review trace for dropouts, spikes or insufficient signal')
