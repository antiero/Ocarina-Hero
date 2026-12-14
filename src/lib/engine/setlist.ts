import { HORI_BOOK, stageSettings, validateSong, type Song, type StageSettings } from './songs';
import { KEYS, load } from './store';

export type StageOverrides = Record<string, Partial<StageSettings>>;

const isObj = (x: unknown): x is Record<string, unknown> =>
	typeof x === 'object' && x !== null && !Array.isArray(x);
const isStringArr = (x: unknown): x is string[] =>
	Array.isArray(x) && x.every((v) => typeof v === 'string');

/** The HORI book followed by the user's own valid songs. */
export function allSongs(): Song[] {
	const raw = load<unknown[]>(KEYS.mySongs, [], Array.isArray);
	const mine: Song[] = [];
	for (const item of raw) {
		const r = validateSong(item);
		if (typeof r !== 'string') mine.push(r);
	}
	return [...HORI_BOOK, ...mine];
}

/** The saved Stage setlist, or the whole HORI book when none is saved. */
export function resolveSetlist(catalog: Song[]): Song[] {
	const byId = new Map(catalog.map((s) => [s.id, s]));
	const savedIds = load<string[]>(KEYS.setlist, [], isStringArr);
	const list = savedIds.map((id) => byId.get(id)).filter((s): s is Song => Boolean(s));
	return list.length > 0 ? list : [...HORI_BOOK];
}

export function loadStageOverrides(): StageOverrides {
	return load<StageOverrides>(KEYS.stage, {}, (x): x is StageOverrides => isObj(x));
}

export function effectiveStage(song: Song, overrides: StageOverrides): StageSettings {
	const bookIdx = HORI_BOOK.findIndex((s) => s.id === song.id);
	const base = stageSettings(song, bookIdx >= 0 ? bookIdx : null);
	return { ...base, ...overrides[song.id] };
}
