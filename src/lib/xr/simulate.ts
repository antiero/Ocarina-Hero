import type { MidiInMessage } from '../engine/midi';
import { REST, type Song } from '../engine/songs';

export type Inject = (m: MidiInMessage) => void;

type Clock = {
	now(): number;
	setTimeout(fn: () => void, ms: number): unknown;
	clearTimeout(id: unknown): void;
};

const realClock: Clock = {
	now: () => performance.now(),
	setTimeout: (fn, ms) => setTimeout(fn, ms),
	clearTimeout: (id) => clearTimeout(id as ReturnType<typeof setTimeout>)
};

/**
 * Plays songs as MIDI note-on / note-off messages, the same messages the
 * USB-MIDI ocarina firmware sends, so the rest of the app can't tell the
 * difference. A little timing and velocity jitter keeps it from sounding
 * mechanical.
 */
export class MidiSimulator {
	#inject: Inject;
	#clock: Clock;
	#timers: unknown[] = [];
	#sounding: number | null = null;
	#channel: number;
	#onEnd: (() => void) | null = null;
	playing = false;

	constructor(inject: Inject, opts: { channel?: number; clock?: Clock } = {}) {
		this.#inject = inject;
		this.#clock = opts.clock ?? realClock;
		this.#channel = opts.channel ?? 1;
	}

	#at(ms: number, fn: () => void) {
		this.#timers.push(this.#clock.setTimeout(fn, Math.max(0, ms)));
	}

	#on(midi: number, velocity: number) {
		this.#sounding = midi;
		this.#inject({ type: 'on', midi, velocity, channel: this.#channel, t: this.#clock.now() });
	}

	#off(midi: number) {
		if (this.#sounding === midi) this.#sounding = null;
		this.#inject({ type: 'off', midi, channel: this.#channel, t: this.#clock.now() });
	}

	/** Schedule one song from `startMs`; returns when it ends, in ms. */
	#schedule(song: Song, startMs: number, humanize: boolean): number {
		const secPerBeat = 60 / song.bpm;
		let t = startMs;
		for (const n of song.notes) {
			const dur = n.beats * secPerBeat * 1000;
			if (n.midi !== REST) {
				const jitter = humanize ? (Math.random() - 0.5) * 24 : 0;
				const on = t + jitter;
				const off = on + Math.max(70, dur * 0.9);
				const vel = humanize ? 88 + Math.round(Math.random() * 30) : 100;
				const midi = n.midi;
				this.#at(on, () => this.#on(midi, vel));
				this.#at(off, () => this.#off(midi));
			}
			t += dur;
		}
		return t;
	}

	/** Play one song through once. */
	play(song: Song, opts: { humanize?: boolean; onEnd?: () => void } = {}) {
		this.stop();
		this.playing = true;
		this.#onEnd = opts.onEnd ?? null;
		const end = this.#schedule(song, 120, opts.humanize ?? true);
		this.#at(end + 60, () => this.#finish());
	}

	/** Play songs one after another, with a breath between, looping. */
	medley(songs: Song[], opts: { gapMs?: number; onSong?: (s: Song) => void } = {}) {
		this.stop();
		if (songs.length === 0) return;
		this.playing = true;
		const gap = opts.gapMs ?? 1600;
		let i = 0;
		const next = () => {
			const song = songs[i % songs.length];
			i++;
			opts.onSong?.(song);
			const end = this.#schedule(song, 0, true);
			this.#at(end + gap, next);
		};
		this.#at(150, next);
	}

	#finish() {
		this.playing = false;
		const cb = this.#onEnd;
		this.#onEnd = null;
		cb?.();
	}

	stop() {
		for (const id of this.#timers) this.#clock.clearTimeout(id);
		this.#timers = [];
		if (this.#sounding !== null) this.#off(this.#sounding);
		const wasPlaying = this.playing;
		this.playing = false;
		this.#onEnd = null;
		return wasPlaying;
	}
}
