"""RAM USB trial only. Keep pads clear and DAW monitoring muted."""
import csv
import queue
import random
import time
from contextlib import nullcontext
from pathlib import Path

import numpy as np
import rtmidi
import sounddevice as sd

PREFIX = [240,125,79,72,3]
NAME = "Ocarina USB-MIDI"
clock = time.perf_counter_ns


class Trial:
    def __init__(self):
        self.source, self.out = rtmidi.MidiIn(), rtmidi.MidiOut()
        for port in (self.source, self.out):
            matches = [i for i,n in enumerate(port.get_ports()) if NAME in n]
            if len(matches)!=1:
                raise RuntimeError("Connect one Ocarina")
            port.open_port(matches[0])
        self.source.ignore_types(sysex=False)
        self.events = queue.Queue()
        self.source.set_callback(lambda e,_: self.events.put((clock(),e[0])))
        self.stats = {}
        self.initial = self.state()

    def send(self, cmd, index=0, value=0):
        self.out.send_message(PREFIX+[cmd,index,value,247])

    def receive(self, timeout=.25):
        deadline = time.monotonic()+timeout
        while True:
            t,msg = self.events.get(timeout=max(0,deadline-time.monotonic()))
            if msg[0]!=191:
                return t,msg
            self.stats[msg[1]]=msg[2]

    def state(self, cmd=0, index=0, value=0):
        self.send(cmd,index,value)
        _,m = self.receive()
        if len(m)!=21 or m[:6]!=PREFIX+[3] or m[18]!=10:
            raise RuntimeError(f"Unexpected response {m}")
        return m[19]

    def set(self, flags):
        for index in (0,1):
            actual = self.state(7,index,(flags>>index)&1)
        assert actual==flags

    def restore(self):
        self.out.send_message([191,109,0])
        self.send(8,0,0)
        time.sleep(.04)
        while not self.events.empty():
            self.events.get()
        self.set(self.initial)

    def verify(self):
        self.set(3)
        self.send(8,0,60)
        assert self.receive()[1]==[144,60,100]
        self.send(7,0,0)
        assert self.receive()[1]==[128,60,0]
        assert self.receive()[1][18:20]==[10,2]
        self.send(8,0,0)
        self.send(8,0,62)
        time.sleep(.14)
        assert self.state()==2
        with sd.RawInputStream(device=NAME, samplerate=32000, channels=1, dtype='int16') as stream:
            def peak():
                stream.read(3200)
                raw,overflow=stream.read(6400)
                assert not overflow
                return max(abs(np.frombuffer(raw,dtype='<i2').astype(int)))
            self.out.send_message([191,109,1])
            assert 2900<=peak()<=3100
            self.set(0)
            assert peak()<=2
            self.set(1)
            assert peak()<=2
            self.set(3)
            self.out.send_message([191,109,1])
            assert 2900<=peak()<=3100
            self.out.send_message([191,109,0])
        print('Four states, note release, mute, unmute and control replies passed',flush=True)

    def block(self, mode, count):
        active = mode=='recording'
        self.set(1 if mode=='off' else 3)
        self.stats.clear()
        peaks, errors = [], []
        def record(data, frames, timing, status):
            if status:
                errors.append(str(status))
            peaks.append(int(np.max(np.abs(data.astype(np.int32)))))
        capture = sd.InputStream(device=NAME, samplerate=32000, channels=1,
                                 dtype='int16',callback=record) if active else nullcontext()
        times = []
        rng = random.Random(261)
        with capture:
            if active:
                self.out.send_message([191,109,1])
            time.sleep(.25)
            for i in range(count):
                note = 60+(i//2)%12
                time.sleep(rng.uniform(.001,.011))
                start = clock()
                self.send(8,0,0 if i%2 else note)
                t,msg = self.receive()
                expected = [128,note,0] if i%2 else [144,note,100]
                if msg!=expected:
                    raise RuntimeError(f"Expected {expected}, got {msg}")
                times.append((t-start)/1e6)
            if active:
                self.out.send_message([191,109,0])
                print('Audio',max(peaks),self.stats,errors,flush=True)
                assert not errors and 2900<=max(peaks)<=3100
                assert self.stats.get(110)==self.stats.get(111)==0
        return times


def main():
    trial = Trial()
    try:
        trial.verify()
        order = ['off','recording','idle','idle','recording','off']
        path = Path(__file__).resolve().parents[1]/'sdk-midi/build-ram/audio/midi.csv'
        totals = {mode:[] for mode in order}
        with path.open('w') as file:
            log=csv.writer(file)
            log.writerow(['block','audio','event','ms'])
            for block, mode in enumerate(order):
                values = trial.block(mode,500)
                print(block,mode,np.percentile(values,[50,95,99,100]),flush=True)
                totals[mode].extend(values)
                log.writerows((block,mode,'off' if i%2 else 'on',t) for i,t in enumerate(values))
                file.flush()
        for mode,v in totals.items():
            print(mode,len(v),np.mean(v),np.std(v),np.percentile(v,[50,95,99,100]))
    finally:
        trial.restore()


if __name__=='__main__':
    main()
