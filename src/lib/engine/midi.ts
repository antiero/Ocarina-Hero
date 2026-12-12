import type { NoteEvent } from './performer';

export interface MidiOut {
  status: 'unsupported' | 'off' | 'ready';
  outputs(): { id: string; name: string }[];
  select(id: string | null): void;
  enable(): Promise<void>;
  send(e: NoteEvent): void;
  program(channel: number, program: number): void;
  trigger(channel: number, note: number): void;
  panic(): void;
  onChange(cb: () => void): () => void;
}

const STORAGE_KEY = 'oh.midi.out';
const TRIGGER_MS = 100;

const ch = (channel: number) => Math.max(0, Math.min(15, Math.round(channel) - 1));

function remembered(): string | null {
  try {
    return localStorage.getItem(STORAGE_KEY);
  } catch {
    return null;
  }
}

function remember(id: string | null) {
  try {
    if (id === null) localStorage.removeItem(STORAGE_KEY);
    else localStorage.setItem(STORAGE_KEY, id);
  } catch {
    /* storage unavailable: selection just won't persist */
  }
}

/**
 * Web MIDI output. Nothing here throws: the performer calls it synchronously,
 * and a throw could skip a later note-off and leave a note stuck.
 */
export function createMidiOut(nav: Navigator = globalThis.navigator): MidiOut {
  const supported = typeof nav?.requestMIDIAccess === 'function';
  let access: MIDIAccess | null = null;
  let port: MIDIOutput | null = null;
  let warned = false;
  const listeners = new Set<() => void>();

  const live = (p: MIDIOutput | undefined) => (p && p.state !== 'disconnected' ? p : null);
  const find = (id: string) => live(access?.outputs.get(id));
  const notify = () => listeners.forEach((cb) => cb());

  function write(target: MIDIOutput | null, data: number[], timestamp?: number) {
    if (!target) return;
    try {
      if (timestamp === undefined) target.send(data);
      else target.send(data, timestamp);
      warned = false;
    } catch (err) {
      if (!warned) {
        warned = true;
        console.warn('MIDI send failed', err);
      }
    }
  }

  function panicOn(target: MIDIOutput | null) {
    for (let c = 0; c < 16; c++) write(target, [0xb0 | c, 123, 0]);
  }

  function onStateChange(ev: Event) {
    const changed = (ev as MIDIConnectionEvent).port;
    if (port && (!find(port.id) || (changed?.id === port.id && changed.state === 'disconnected'))) {
      port = null;
    }
    if (!port) {
      const id = remembered();
      if (id !== null) port = find(id);
    }
    notify();
  }

  const self: MidiOut = {
    get status() {
      if (!supported) return 'unsupported';
      return port ? 'ready' : 'off';
    },
    outputs() {
      if (!access) return [];
      return [...access.outputs.values()]
        .filter((p) => p.state !== 'disconnected')
        .map((p) => ({ id: p.id, name: p.name ?? p.id }));
    },
    select(id) {
      panicOn(port);
      port = id === null ? null : find(id);
      remember(id);
      notify();
    },
    async enable() {
      if (!supported) return;
      if (!access) {
        try {
          access = await nav.requestMIDIAccess();
        } catch (err) {
          console.warn('MIDI access failed', err);
          return;
        }
        access.addEventListener('statechange', onStateChange);
      }
      const id = remembered();
      port = (id !== null ? find(id) : null) ?? null;
      if (!port) {
        const iac = [...access.outputs.values()].find((p) => live(p) && p.name?.includes('IAC'));
        port = iac ?? null;
      }
      notify();
    },
    send(e) {
      if (e.type === 'on') write(port, [0x90 | ch(e.channel), e.midi, e.velocity]);
      else write(port, [0x80 | ch(e.channel), e.midi, 0]);
    },
    program(channel, program) {
      write(port, [0xc0 | ch(channel), program]);
    },
    trigger(channel, note) {
      // The note-off rides the Web MIDI timestamp: timers are throttled in hidden tabs.
      write(port, [0x90 | ch(channel), note, 127]);
      write(port, [0x80 | ch(channel), note, 0], performance.now() + TRIGGER_MS);
    },
    panic() {
      panicOn(port);
    },
    onChange(cb) {
      listeners.add(cb);
      return () => listeners.delete(cb);
    }
  };
  return self;
}
