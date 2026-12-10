import {
	PADS,
	padsFromMask,
	primaryFingering,
	type Fingering,
	type FingeringMode,
	type PadId
} from './fingering';
import { pitches, type Song } from './songs';
import { KEYS, load, save } from './store';

export type PracticePadState = 'cover' | 'ok' | 'need' | 'lift' | 'touch' | null;

export function padStates(
	target: Fingering,
	mask: number,
	mode: FingeringMode = 'hori'
): Record<PadId, PracticePadState> {
	const touched = padsFromMask(mask);
	const out = {} as Record<PadId, PracticePadState>;

	if (mode === 'zelda') {
		const noteTouched = new Set<PadId>(
			[...touched].filter((p) => p !== 'left_thumb' && p !== 'right_thumb')
		);
		const anyNote = noteTouched.size > 0;
		const targetSatisfied = [...target.pads].some((p) => noteTouched.has(p));

		for (const pad of PADS) {
			if (pad === 'left_thumb' || pad === 'right_thumb') {
				out[pad] = touched.has(pad) ? 'touch' : null;
				continue;
			}
			const inTarget = target.pads.has(pad);
			if (!anyNote) {
				out[pad] = inTarget ? 'cover' : null;
			} else if (inTarget) {
				out[pad] = noteTouched.has(pad) ? 'ok' : targetSatisfied ? null : 'need';
			} else {
				out[pad] = noteTouched.has(pad) ? 'lift' : null;
			}
		}
		return out;
	}

	const anyTouched = touched.size > 0;
	for (const pad of PADS) {
		const inTarget = target.pads.has(pad);
		if (!anyTouched) {
			out[pad] = inTarget ? 'cover' : null;
		} else if (inTarget) {
			out[pad] = touched.has(pad) ? 'ok' : 'need';
		} else {
			out[pad] = touched.has(pad) ? 'lift' : null;
		}
	}
	return out;
}

export class PracticeRun {
	#pitches: number[];
	#index = 0;
	#clean = true;

	constructor(song: Song, from = 0, to?: number) {
		const all = pitches(song);
		this.#pitches = all.slice(from, to ?? all.length);
	}

	get index(): number {
		return this.#index;
	}

	get length(): number {
		return this.#pitches.length;
	}

	get done(): boolean {
		return this.#index >= this.#pitches.length;
	}

	get clean(): boolean {
		return this.#clean;
	}

	target(mode: FingeringMode = 'hori'): Fingering | null {
		if (this.done) return null;
		return primaryFingering(this.#pitches[this.#index], mode);
	}

	played(midi: number): 'advance' | 'wrong' | 'ignored' {
		if (this.done) return 'ignored';
		if (midi === this.#pitches[this.#index]) {
			this.#index++;
			return 'advance';
		}
		this.#clean = false;
		return 'wrong';
	}
}

const isStringArray = (x: unknown): x is string[] =>
	Array.isArray(x) && x.every((v) => typeof v === 'string');

export function learned(): Set<string> {
	return new Set(load<string[]>(KEYS.progress, [], isStringArray));
}

export function markLearned(songId: string): void {
	const set = learned();
	set.add(songId);
	save(KEYS.progress, [...set]);
}
