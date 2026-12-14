import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { createMidiIn, createMidiOut } from './midi';
import type { NoteEvent } from './performer';

type Sent = { data: number[]; ts?: number };

class FakePort {
  sent: Sent[] = [];
  state = 'connected';
  throwOnSend = false;
  constructor(public id: string, public name: string) {}
  send(data: number[], ts?: number) {
    if (this.throwOnSend) throw new Error('boom');
    this.sent.push({ data: [...data], ts });
  }
}

class FakeInput extends EventTarget {
  state = 'connected';
  constructor(public id: string, public name: string) {
    super();
  }
  emit(data: number[], timeStamp = 500) {
    const ev = new Event('midimessage') as Event & { data: Uint8Array };
    ev.data = new Uint8Array(data);
    Object.defineProperty(ev, 'timeStamp', { value: timeStamp });
    this.dispatchEvent(ev);
  }
}

class FakeAccess extends EventTarget {
  outputs = new Map<string, FakePort>();
  inputs = new Map<string, FakeInput>();
  add(p: FakePort) {
    this.outputs.set(p.id, p);
    this.#fire(p);
  }
  setState(p: FakePort, state: string) {
    p.state = state;
    this.#fire(p);
  }
  remove(p: FakePort) {
    this.outputs.delete(p.id);
    p.state = 'disconnected';
    this.#fire(p);
  }
  #fire(port: FakePort) {
    const e = new Event('statechange') as Event & { port: FakePort };
    e.port = port;
    this.dispatchEvent(e);
  }
}

function setup(ports: FakePort[] = [new FakePort('a', 'Bus A'), new FakePort('b', 'IAC Driver Bus 1')]) {
  const access = new FakeAccess();
  for (const p of ports) access.outputs.set(p.id, p);
  const nav = { requestMIDIAccess: vi.fn(async () => access) } as unknown as Navigator;
  return { access, nav, ports, midi: createMidiOut(nav) };
}

const on = (midi: number, channel: number, velocity = 100): NoteEvent => ({
  type: 'on', midi, channel, velocity, fingering: {} as never, t: 0
});
const off = (midi: number, channel: number): NoteEvent => ({ type: 'off', midi, channel, t: 0 });

beforeEach(() => {
  localStorage.clear();
  vi.spyOn(performance, 'now').mockReturnValue(1000);
});
afterEach(() => vi.restoreAllMocks());

describe('createMidiOut', () => {
  it('reports unsupported without requestMIDIAccess', () => {
    expect(createMidiOut({} as Navigator).status).toBe('unsupported');
  });

  it('sends note-on and note-off with 1-based channels', async () => {
    const { midi, ports } = setup();
    localStorage.setItem('oh.midi.out', 'a');
    await midi.enable();
    midi.send(on(60, 1, 100));
    midi.send(off(60, 2));
    expect(ports[0].sent.map((s) => s.data)).toEqual([[0x90, 60, 100], [0x81, 60, 0]]);
  });

  it('sends program change', async () => {
    const { midi, ports } = setup();
    localStorage.setItem('oh.midi.out', 'a');
    await midi.enable();
    midi.program(3, 5);
    expect(ports[0].sent[0].data).toEqual([0xc2, 5]);
  });

  it('trigger sends note-on now and a timestamped note-off 100 ms later', async () => {
    const { midi, ports } = setup();
    localStorage.setItem('oh.midi.out', 'a');
    await midi.enable();
    midi.trigger(16, 61);
    expect(ports[0].sent).toEqual([
      { data: [0x9f, 61, 127], ts: undefined },
      { data: [0x8f, 61, 0], ts: 1100 }
    ]);
  });

  it('panic sends CC123 on all 16 channels', async () => {
    const { midi, ports } = setup();
    localStorage.setItem('oh.midi.out', 'a');
    await midi.enable();
    midi.panic();
    expect(ports[0].sent.map((s) => s.data)).toEqual(
      Array.from({ length: 16 }, (_, c) => [0xb0 | c, 123, 0])
    );
  });

  it('select panics the old output first and remembers the new id', async () => {
    const { midi, ports } = setup();
    localStorage.setItem('oh.midi.out', 'a');
    await midi.enable();
    midi.select('b');
    expect(ports[0].sent).toHaveLength(16);
    expect(ports[1].sent).toHaveLength(0);
    expect(localStorage.getItem('oh.midi.out')).toBe('b');
    midi.send(on(60, 1));
    expect(ports[1].sent).toHaveLength(1);
  });

  it('lists outputs', async () => {
    const { midi } = setup();
    await midi.enable();
    expect(midi.outputs()).toEqual([
      { id: 'a', name: 'Bus A' },
      { id: 'b', name: 'IAC Driver Bus 1' }
    ]);
  });

  describe('enable selection', () => {
    it('uses the remembered output', async () => {
      const { midi, ports } = setup();
      localStorage.setItem('oh.midi.out', 'a');
      await midi.enable();
      midi.send(on(60, 1));
      expect(ports[0].sent).toHaveLength(1);
      expect(midi.status).toBe('ready');
    });

    it('falls back to the first IAC output when the remembered one is missing', async () => {
      const { midi, ports } = setup();
      localStorage.setItem('oh.midi.out', 'gone');
      await midi.enable();
      midi.send(on(60, 1));
      expect(ports[1].sent).toHaveLength(1);
    });

    it('selects none when there is no IAC output', async () => {
      const { midi, ports } = setup([new FakePort('a', 'Bus A')]);
      await midi.enable();
      expect(midi.status).toBe('off');
      midi.send(on(60, 1));
      expect(ports[0].sent).toHaveLength(0);
    });
  });

  describe('removed output', () => {
    it('goes off without throwing, and reselects when it returns', async () => {
      const { midi, access, ports } = setup();
      localStorage.setItem('oh.midi.out', 'a');
      await midi.enable();
      const cb = vi.fn();
      midi.onChange(cb);
      access.remove(ports[0]);
      expect(midi.status).toBe('off');
      expect(cb).toHaveBeenCalled();
      expect(() => midi.send(on(60, 1))).not.toThrow();
      const back = new FakePort('a', 'Bus A');
      access.add(back);
      expect(midi.status).toBe('ready');
      midi.send(on(60, 1));
      expect(back.sent).toHaveLength(1);
    });

    it('handles a port that stays listed as disconnected', async () => {
      const { midi, access, ports } = setup();
      localStorage.setItem('oh.midi.out', 'a');
      await midi.enable();
      access.setState(ports[0], 'disconnected');
      expect(midi.status).toBe('off');
      expect(midi.outputs().map((o) => o.id)).toEqual(['b']);
      access.setState(ports[0], 'connected');
      expect(midi.status).toBe('ready');
    });

    it('does not reselect a returning port that is not the remembered id', async () => {
      const { midi, access, ports } = setup();
      localStorage.setItem('oh.midi.out', 'a');
      await midi.enable();
      midi.select(null);
      access.setState(ports[1], 'disconnected');
      access.setState(ports[1], 'connected');
      expect(midi.status).toBe('off');
    });
  });

  describe('never throws', () => {
    it('swallows send failures and warns once per burst', async () => {
      const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
      const { midi, ports } = setup();
      localStorage.setItem('oh.midi.out', 'a');
      await midi.enable();
      ports[0].throwOnSend = true;
      expect(() => {
        midi.send(on(60, 1));
        midi.send(off(60, 1));
        midi.program(1, 1);
        midi.trigger(16, 60);
        midi.panic();
      }).not.toThrow();
      expect(warn).toHaveBeenCalledTimes(1);
      ports[0].throwOnSend = false;
      midi.send(on(60, 1));
      ports[0].throwOnSend = true;
      midi.send(on(60, 1));
      expect(warn).toHaveBeenCalledTimes(2);
    });

    it('does nothing and does not throw with no port selected', () => {
      const { midi } = setup();
      expect(() => {
        midi.send(on(60, 1));
        midi.program(1, 1);
        midi.trigger(16, 60);
        midi.panic();
        midi.select('nope');
      }).not.toThrow();
    });

    it('survives a rejected requestMIDIAccess', async () => {
      vi.spyOn(console, 'warn').mockImplementation(() => {});
      const nav = { requestMIDIAccess: vi.fn(async () => { throw new Error('denied'); }) } as unknown as Navigator;
      const midi = createMidiOut(nav);
      await expect(midi.enable()).resolves.toBeUndefined();
      expect(midi.status).toBe('off');
    });
  });
});

describe('createMidiIn', () => {
  function setupIn(inputs: FakeInput[] = [new FakeInput('in-1', 'HORI Ocarina MIDI'), new FakeInput('in-2', 'Keyboard')]) {
    const access = new FakeAccess();
    for (const p of inputs) access.inputs.set(p.id, p);
    const nav = { requestMIDIAccess: vi.fn(async () => access) } as unknown as Navigator;
    return { access, nav, inputs, midiIn: createMidiIn(nav) };
  }

  it('reports unsupported without requestMIDIAccess', () => {
    expect(createMidiIn({} as Navigator).status).toBe('unsupported');
  });

  it('listens to all connected inputs by default and parses note-on, note-off, and panic', async () => {
    const { midiIn, inputs } = setupIn();
    const msgs: unknown[] = [];
    midiIn.onMessage((m) => msgs.push(m));

    await midiIn.enable();
    expect(midiIn.status).toBe('ready');
    expect(midiIn.selected).toBe('all');

    inputs[0].emit([0x90, 74, 110], 100);
    inputs[0].emit([0x90, 74, 0], 200);
    inputs[1].emit([0x82, 60, 0], 300);
    inputs[0].emit([0xb0, 123, 0], 400);

    expect(msgs).toEqual([
      { type: 'on', midi: 74, velocity: 110, channel: 1, t: 100 },
      { type: 'off', midi: 74, channel: 1, t: 200 },
      { type: 'off', midi: 60, channel: 3, t: 300 },
      { type: 'panic', channel: 1, t: 400 }
    ]);
  });

  it('filters to a single selected input or disables with null', async () => {
    const { midiIn, inputs } = setupIn();
    const msgs: unknown[] = [];
    midiIn.onMessage((m) => msgs.push(m));
    await midiIn.enable();

    midiIn.select('in-1');
    inputs[0].emit([0x90, 62, 90], 10);
    inputs[1].emit([0x90, 64, 90], 20);
    expect(msgs).toHaveLength(1);
    expect(localStorage.getItem('oh.midi.in')).toBe('in-1');

    midiIn.select(null);
    expect(midiIn.status).toBe('off');
    inputs[0].emit([0x90, 62, 90], 30);
    expect(msgs).toHaveLength(1);
  });

  it('inject delivers simulated messages to listeners without any MIDI access', () => {
    const midiIn = createMidiIn({} as Navigator);
    const msgs: unknown[] = [];
    midiIn.onMessage((m) => msgs.push(m));
    midiIn.inject({ type: 'on', midi: 69, velocity: 100, channel: 1, t: 5 });
    midiIn.inject({ type: 'off', midi: 69, channel: 1, t: 9 });
    expect(msgs).toEqual([
      { type: 'on', midi: 69, velocity: 100, channel: 1, t: 5 },
      { type: 'off', midi: 69, channel: 1, t: 9 }
    ]);
  });
});
