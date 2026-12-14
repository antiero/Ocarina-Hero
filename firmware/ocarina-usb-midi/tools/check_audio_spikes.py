"""Exercise the RAM-only USB path. Never open the system default input."""
import argparse
import numpy as np
import rtmidi
import sounddevice as sd


def check(mode, seconds):
    source, out = rtmidi.MidiIn(), rtmidi.MidiOut()
    for port in (source, out):
        port.open_port(next(i for i, name in enumerate(port.get_ports())
                            if 'Ocarina USB-MIDI' in name))
    stats = {}
    peak = spikes = jumps = overflows = notes = 0
    last = 0
    with sd.RawInputStream(device='Ocarina USB-MIDI', samplerate=32000,
                           channels=1, dtype='int16') as stream:
        try:
            if mode:
                out.send_message([191,109,mode])
            for sec in range(seconds):
                raw, overflow = stream.read(32000)
                overflows += int(overflow)
                x = np.frombuffer(raw,dtype='<i2').astype(np.int32)
                peak = max(peak, int(abs(x).max()))
                bad = np.flatnonzero(abs(x)>3200)
                if len(bad) and not spikes:
                    i=int(bad[0])
                    print('First spike', sec*32000+i, x[max(0,i-12):i+20])
                spikes += len(bad)
                edges = np.flatnonzero(abs(np.diff(x,prepend=last))>600)
                if mode and len(edges) and not jumps:
                    i=int(edges[0])
                    print('First discontinuity', sec*32000+i, x[max(0,i-10):i+14])
                jumps += len(edges)
                last = x[-1]
                while (event := source.get_message()):
                    msg = event[0]
                    if msg[0]==191:
                        stats[msg[1]]=msg[2]
                    if msg[0]==144:
                        notes+=1
                if sec%10==0 or sec+1==seconds:
                    print(sec+1, 'peak',peak,'spikes',spikes,'jumps',jumps,
                          'overflow',overflows,'notes',notes,'CC',stats,flush=True)
        finally:
            if mode:
                out.send_message([191,109,0])
    if not mode and (not notes or peak<100):
        raise SystemExit('Inconclusive live capture. Play notes with the default patch.')
    if mode and (peak<2900 or stats.get(110)!=0 or stats.get(111)!=0):
        raise SystemExit('Missing tone or firmware reported a fault')
    if spikes or overflows or (mode and jumps):
        raise SystemExit('Signal integrity check failed')


if __name__ == '__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('mode',choices=['live','fixed'])
    parser.add_argument('seconds',type=int,choices=range(1,116))
    args = parser.parse_args()
    check(['live','fixed'].index(args.mode),args.seconds)
