import { validateSong } from './songs';

export const KEYS = {
	mySongs: 'oh.songs.v1',
	progress: 'oh.progress.v1',
	settings: 'oh.settings.v1',
	setlist: 'oh.setlist.v1',
	stage: 'oh.stage.v1'
} as const;

const ALL_KEYS = Object.values(KEYS);
const EXPORT_VERSION = 1;

function storage(): Storage | null {
	try {
		return typeof localStorage === 'undefined' ? null : localStorage;
	} catch {
		return null;
	}
}

export function load<T>(key: string, fallback: T, guard: (x: unknown) => x is T): T {
	try {
		const raw = storage()?.getItem(key);
		if (raw == null) return fallback;
		const parsed: unknown = JSON.parse(raw);
		return guard(parsed) ? parsed : fallback;
	} catch {
		return fallback;
	}
}

export function save<T>(key: string, value: T): void {
	try {
		storage()?.setItem(key, JSON.stringify(value));
	} catch {
		// quota or private mode: keep running without persistence
	}
}

const isObj = (x: unknown): x is Record<string, unknown> =>
	typeof x === 'object' && x !== null && !Array.isArray(x);

function checkEntry(key: string, value: unknown): string | null {
	switch (key) {
		case KEYS.mySongs: {
			if (!Array.isArray(value)) return 'My songs must be a list';
			for (const s of value) {
				const r = validateSong(s);
				if (typeof r === 'string') return r;
			}
			return null;
		}
		case KEYS.setlist:
			return Array.isArray(value) ? null : 'Setlist must be a list';
		case KEYS.stage:
			return isObj(value) && Object.values(value).every(isObj) ? null : 'Stage settings are malformed';
		default:
			return isObj(value) ? null : `${key} must be an object`;
	}
}

export function exportAll(): string {
	const data: Record<string, unknown> = {};
	const s = storage();
	for (const key of ALL_KEYS) {
		try {
			const raw = s?.getItem(key);
			if (raw != null) data[key] = JSON.parse(raw);
		} catch {
			// skip corrupt entries
		}
	}
	return JSON.stringify({ version: EXPORT_VERSION, data });
}

export function importAll(json: string): true | string {
	let parsed: unknown;
	try {
		parsed = JSON.parse(json);
	} catch {
		return 'Not a valid backup file';
	}
	if (!isObj(parsed) || parsed.version !== EXPORT_VERSION || !isObj(parsed.data)) {
		return 'Not an Ocarina Hero backup';
	}
	const entries = Object.entries(parsed.data);
	for (const [key, value] of entries) {
		if (!ALL_KEYS.includes(key as (typeof ALL_KEYS)[number])) return `Unknown entry: ${key}`;
		const err = checkEntry(key, value);
		if (err) return err;
	}
	for (const [key, value] of entries) save(key, value);
	return true;
}
