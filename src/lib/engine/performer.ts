import { hasActivePad, lookup, type Fingering, type FingeringMode } from './fingering';
import type { OcarinaFrame } from './hid';

export type NoteEvent =
  | { type: 'on'; midi: number; channel: number; velocity: number; fingering: Fingering; t: number }
  | { type: 'off'; midi: number; channel: number; t: number };

export type PerformerOptions = {
  settleMs: number;
  legato: boolean;
  velocity: number;
  channel: number;
  transpose: number;
  tapToPlay?: boolean;
  fingering?: FingeringMode;
};

type Sounding = { midi: number; channel: number; fingering: Fingering };

const clampMidi = (n: number) => Math.max(0, Math.min(127, n));

/**
 * Turns ocarina frames into note events. Time comes only from frame.t, with no
 * timers, so it keeps working while the page is hidden.
 */
export class Performer {
  #opts: PerformerOptions;
  #emit: (e: NoteEvent) => void;
  #sounding: Sounding | null = null;
  #held: Fingering | null = null;
  #mask = 0;
  #pending: Fingering | null = null;
  #pendingSince = 0;
  #lastT = 0;

  constructor(opts: PerformerOptions, emit: (e: NoteEvent) => void) {
    this.#opts = { ...opts };
    this.#emit = emit;
  }

  get sounding() {
    return this.#sounding;
  }
  get held() {
    return this.#held;
  }
  get mask() {
    return this.#mask;
  }

  frame(f: OcarinaFrame): void {
    this.#lastT = f.t;
    this.#mask = f.mask;
    const fingering = lookup(f.mask, this.#opts.fingering);
    this.#held = fingering;

    const isButtonMode = this.#opts.fingering === 'zelda';
    const hasPad = hasActivePad(f.mask, this.#opts.fingering);
    const active = (f.play && (!isButtonMode || hasPad)) || (Boolean(this.#opts.tapToPlay) && hasPad);
    if (!active) {
      this.stop(f.t);
      return;
    }
    // Unknown fingering: nothing starts, and a sounding note holds.
    if (!fingering) {
      this.#pending = null;
      return;
    }

    const midi = clampMidi(fingering.midi + this.#opts.transpose);
    if (!this.#sounding) {
      this.#start(fingering, midi, f.t);
      return;
    }
    if (midi === this.#sounding.midi) {
      this.#pending = null;
      return;
    }
    if (this.#pending?.midi !== fingering.midi) {
      this.#pending = fingering;
      this.#pendingSince = f.t;
    }
    if (f.t - this.#pendingSince >= this.#opts.settleMs) this.#start(fingering, midi, f.t);
  }

  setOptions(p: Partial<PerformerOptions>): void {
    const next = { ...this.#opts, ...p };
    const moves =
      next.channel !== this.#opts.channel ||
      next.transpose !== this.#opts.transpose ||
      next.fingering !== this.#opts.fingering ||
      next.tapToPlay !== this.#opts.tapToPlay;
    if (moves) this.stop();
    this.#opts = next;
  }

  stop(t: number = this.#lastT): void {
    const s = this.#sounding;
    this.#sounding = null;
    this.#pending = null;
    if (s) this.#emit({ type: 'off', midi: s.midi, channel: s.channel, t });
  }

  #start(fingering: Fingering, midi: number, t: number): void {
    const prev = this.#sounding;
    const { channel, velocity, legato } = this.#opts;
    this.#sounding = { midi, channel, fingering };
    this.#pending = null;
    const on: NoteEvent = { type: 'on', midi, channel, velocity, fingering, t };
    const off: NoteEvent | null = prev ? { type: 'off', midi: prev.midi, channel: prev.channel, t } : null;
    if (legato) {
      this.#emit(on);
      if (off) this.#emit(off);
    } else {
      if (off) this.#emit(off);
      this.#emit(on);
    }
  }
}
