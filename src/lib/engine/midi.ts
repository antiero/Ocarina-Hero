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

export type MidiInMessage =
  | { type: 'on'; midi: number; velocity: number; channel: number; t: number }
  | { type: 'off'; midi: number; channel: number; t: number }
  | { type: 'panic'; channel: number; t: number };

export interface MidiIn {
  status: 'unsupported' | 'off' | 'ready';
  selected: string | null;
  inputs(): { id: string; name: string }[];
  select(id: string | null): void;
  enable(): Promise<void>;
  onMessage(cb: (m: MidiInMessage) => void): () => void;
  onChange(cb: () => void): () => void;
  /** Feed a message in as if a MIDI input sent it (used by the note simulator). */
  inject(m: MidiInMessage): void;
}

const STORAGE_KEY = 'oh.midi.out';
const STORAGE_IN_KEY = 'oh.midi.in';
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

function readStoredIn(): string | null {
  try {
    const v = localStorage.getItem(STORAGE_IN_KEY);
    if (v === null) return 'all';
    if (v === '') return null;
    return v;
  } catch {
    return 'all';
  }
}

function writeStoredIn(id: string | null) {
  try {
    if (id === 'all') localStorage.removeItem(STORAGE_IN_KEY);
    else if (id === null) localStorage.setItem(STORAGE_IN_KEY, '');
    else localStorage.setItem(STORAGE_IN_KEY, id);
  } catch {
    /* storage unavailable */
  }
}

/**
 * Web MIDI input. Listens to connected MIDIInput ports and emits parsed
 * note-on / note-off / all-notes-off messages.
 */
export function createMidiIn(nav: Navigator = globalThis.navigator): MidiIn {
  const supported = typeof nav?.requestMIDIAccess === 'function';
  let access: MIDIAccess | null = null;
  let selectedId: string | null = readStoredIn();
  const attached = new Set<MIDIInput>();
  const msgListeners = new Set<(m: MidiInMessage) => void>();
  const changeListeners = new Set<() => void>();

  const live = (p: MIDIInput | undefined) => (p && p.state !== 'disconnected' ? p : null);
  const notify = () => changeListeners.forEach((cb) => cb());

  function onMidiMessage(ev: MIDIMessageEvent) {
    const data = ev.data;
    if (!data || data.length < 2) return;
    const status = data[0];
    const cmd = status & 0xf0;
    const channel = (status & 0x0f) + 1;
    const d1 = data[1] & 0x7f;
    const d2 = data.length >= 3 ? data[2] & 0x7f : 0;
    const t = ev.timeStamp || performance.now();

    if (cmd === 0x90 && d2 > 0) {
      msgListeners.forEach((cb) => cb({ type: 'on', midi: d1, velocity: d2, channel, t }));
    } else if (cmd === 0x80 || (cmd === 0x90 && d2 === 0)) {
      msgListeners.forEach((cb) => cb({ type: 'off', midi: d1, channel, t }));
    } else if (cmd === 0xb0 && (d1 === 120 || d1 === 123)) {
      msgListeners.forEach((cb) => cb({ type: 'panic', channel, t }));
    }
  }

  function syncListeners() {
    for (const inp of attached) {
      inp.removeEventListener('midimessage', onMidiMessage as EventListener);
    }
    attached.clear();
    if (!access || selectedId === null) return;
    for (const inp of access.inputs.values()) {
      if (!live(inp)) continue;
      if (selectedId === 'all' || inp.id === selectedId) {
        inp.addEventListener('midimessage', onMidiMessage as EventListener);
        attached.add(inp);
      }
    }
  }

  function onStateChange() {
    syncListeners();
    notify();
  }

  return {
    get status() {
      if (!supported) return 'unsupported';
      return attached.size > 0 ? 'ready' : 'off';
    },
    get selected() {
      return selectedId;
    },
    inputs() {
      if (!access) return [];
      return [...access.inputs.values()]
        .filter((p) => p.state !== 'disconnected')
        .map((p) => ({ id: p.id, name: p.name ?? p.id }));
    },
    select(id) {
      selectedId = id;
      writeStoredIn(id);
      syncListeners();
      notify();
    },
    async enable() {
      if (!supported) return;
      if (!access) {
        try {
          access = await nav.requestMIDIAccess();
        } catch (err) {
          console.warn('MIDI input access failed', err);
          return;
        }
        access.addEventListener('statechange', onStateChange);
      }
      selectedId = readStoredIn();
      syncListeners();
      notify();
    },
    onMessage(cb) {
      msgListeners.add(cb);
      return () => msgListeners.delete(cb);
    },
    inject(m) {
      msgListeners.forEach((cb) => cb(m));
    },
    onChange(cb) {
      changeListeners.add(cb);
      return () => changeListeners.delete(cb);
    }
  };
}
