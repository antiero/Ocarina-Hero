export type SongNote = { midi: number; beats: number }; // midi -1 = rest

export type StageSettings = {
	channel: number;
	transpose: number;
	voice: boolean;
	program: number | null;
	triggerNote: number;
	triggerMode: 'once' | 'every';
};

export type Song = {
	id: string;
	title: string;
	source: 'hori-book' | 'mine';
	timeSignature: [number, number];
	bpm: number;
	notes: SongNote[];
	phrases?: number[];
	stage?: Partial<StageSettings>;
};

export const REST = -1;
export const MIN_WRITTEN = 57;
export const MAX_WRITTEN = 81;

export { HORI_BOOK } from './hori-book';

export function pitches(song: Song): number[] {
	return song.notes.filter((n) => n.midi !== REST).map((n) => n.midi);
}

export function stageSettings(song: Song, bookIndex: number | null): StageSettings {
	return {
		channel: 1,
		transpose: 0,
		voice: true,
		program: null,
		triggerNote: bookIndex === null ? 72 : 60 + bookIndex,
		triggerMode: 'once',
		...song.stage
	};
}

const isObj = (x: unknown): x is Record<string, unknown> =>
	typeof x === 'object' && x !== null && !Array.isArray(x);

export function validateSong(x: unknown): Song | string {
	if (!isObj(x)) return 'Song must be an object';
	if (typeof x.id !== 'string' || !x.id) return 'Song needs an id';
	if (typeof x.title !== 'string' || !x.title.trim()) return 'Song needs a title';
	if (x.source !== 'mine' && x.source !== 'hori-book') return `${x.title}: bad source`;
	const ts = x.timeSignature;
	if (
		!Array.isArray(ts) || ts.length !== 2 ||
		!Number.isInteger(ts[0]) || ts[0] < 1 || ts[0] > 32 ||
		![1, 2, 4, 8, 16, 32].includes(ts[1])
	) {
		return `${x.title}: bad time signature`;
	}
	if (typeof x.bpm !== 'number' || !Number.isFinite(x.bpm) || x.bpm <= 0) {
		return `${x.title}: bpm must be above 0`;
	}
	if (!Array.isArray(x.notes) || x.notes.length === 0) return `${x.title}: no notes`;
	for (const [i, n] of x.notes.entries()) {
		if (!isObj(n) || typeof n.midi !== 'number' || typeof n.beats !== 'number') {
			return `${x.title}: note ${i + 1} is malformed`;
		}
		if (!Number.isFinite(n.beats) || n.beats <= 0) return `${x.title}: note ${i + 1} needs beats above 0`;
		if (n.midi !== REST && (!Number.isInteger(n.midi) || n.midi < MIN_WRITTEN || n.midi > MAX_WRITTEN)) {
			return `${x.title}: note ${n.midi} is outside ${MIN_WRITTEN}-${MAX_WRITTEN}`;
		}
	}
	if (x.phrases !== undefined && (!Array.isArray(x.phrases) || !x.phrases.every((p) => Number.isInteger(p) && p >= 0))) {
		return `${x.title}: bad phrases`;
	}
	if (x.stage !== undefined && !isObj(x.stage)) return `${x.title}: bad stage settings`;
	return x as unknown as Song;
}
