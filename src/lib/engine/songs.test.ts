// @vitest-environment jsdom
import { beforeEach, describe, expect, it } from 'vitest';
import { HORI_BOOK, pitches, stageSettings, validateSong } from './songs';
import { KEYS, exportAll, importAll, load, save } from './store';
import { primaryFingering } from './fingering';

const D = 62, F = 65, A = 69, B = 71, D2 = 74;

describe('HORI_BOOK', () => {
	it('lists the 12 songs in book order', () => {
		expect(HORI_BOOK.map((s) => s.title)).toEqual([
			"Zelda's Lullaby", 'Song of Time', "Sun's Song", 'Song of Storms', "Epona's Song", "Saria's Song",
			'Minuet of Forest', 'Bolero of Fire', 'Serenade of Water', 'Requiem of Spirit', 'Nocturne of Shadow',
			'Prelude of Light'
		]);
		expect(HORI_BOOK.map((s) => s.id)).toEqual([
			'zeldas-lullaby', 'song-of-time', 'suns-song', 'song-of-storms', 'eponas-song', 'sarias-song',
			'minuet-of-forest', 'bolero-of-fire', 'serenade-of-water', 'requiem-of-spirit',
			'nocturne-of-shadow', 'prelude-of-light'
		]);
	});

	it('has the book pitches', () => {
		expect(HORI_BOOK.map(pitches)).toEqual([
			[B, D2, A, B, D2, A], [A, D, F, A, D, F], [A, F, D2, A, F, D2], [D, F, D2, D, F, D2],
			[D2, B, A, D2, B, A], [F, A, B, F, A, B], [D, D2, B, A, B, A], [F, D, F, D, A, F, A, F],
			[D, F, A, A, B], [D, F, D, A, F, D], [B, A, A, D, B, A, F], [D2, A, D2, A, B, D2]
		]);
	});

	it('uses only playable notes', () => {
		for (const s of HORI_BOOK) {
			for (const p of pitches(s)) {
				expect([62, 65, 69, 71, 74]).toContain(p);
				expect(primaryFingering(p)).not.toBeNull();
			}
			expect(validateSong(s)).toBe(s);
		}
	});

	it('fills a whole number of bars', () => {
		// Exceptions (songs that start with a pickup) would be listed here with the reason. None so far.
		const pickups = new Set<string>();
		for (const s of HORI_BOOK) {
			if (pickups.has(s.id)) continue;
			const [num, den] = s.timeSignature;
			const total = s.notes.reduce((t, x) => t + x.beats, 0);
			expect(total % ((num * 4) / den), s.title).toBe(0);
		}
	});

	it('has the PDF time signatures', () => {
		expect(HORI_BOOK.map((s) => s.timeSignature.join('/'))).toEqual([
			'3/4', '4/4', '3/4', '3/4', '3/4', '2/4', '3/4', '3/4', '3/4', '4/4', '4/4', '4/4'
		]);
	});
});

describe('stageSettings', () => {
	it('fills defaults', () => {
		expect(stageSettings(HORI_BOOK[2], 2)).toEqual({
			channel: 1, transpose: 0, voice: true, program: null, triggerNote: 62, triggerMode: 'once'
		});
		expect(stageSettings({ ...HORI_BOOK[0], source: 'mine', stage: { channel: 5 } }, null)).toMatchObject({
			channel: 5, triggerNote: 72
		});
	});
});

describe('validateSong', () => {
	const ok = { id: 'x', title: 'X', source: 'mine', timeSignature: [4, 4], bpm: 100, notes: [{ midi: 62, beats: 1 }] };
	it('accepts a good song', () => expect(validateSong(ok)).toEqual(ok));
	it('rejects junk', () => expect(typeof validateSong({})).toBe('string'));
	it('names an out-of-range note', () => {
		const r = validateSong({ ...ok, notes: [{ midi: 90, beats: 1 }] });
		expect(r).toEqual(expect.stringContaining('90'));
	});
	it('rejects bad title, beats, signature, bpm', () => {
		expect(typeof validateSong({ ...ok, title: ' ' })).toBe('string');
		expect(typeof validateSong({ ...ok, notes: [{ midi: 62, beats: 0 }] })).toBe('string');
		expect(typeof validateSong({ ...ok, timeSignature: [4, 3] })).toBe('string');
		expect(typeof validateSong({ ...ok, bpm: 0 })).toBe('string');
	});
	it('allows rests', () => {
		expect(typeof validateSong({ ...ok, notes: [{ midi: -1, beats: 1 }] })).toBe('object');
	});
});

describe('store', () => {
	beforeEach(() => localStorage.clear());

	it('load falls back on corrupt JSON', () => {
		localStorage.setItem(KEYS.settings, '{nope');
		const guard = (x: unknown): x is { a: number } => typeof x === 'object' && x !== null;
		expect(load(KEYS.settings, { a: 1 }, guard)).toEqual({ a: 1 });
	});

	it('save then load round-trips', () => {
		save(KEYS.setlist, ['a']);
		expect(load(KEYS.setlist, [] as string[], Array.isArray as (x: unknown) => x is string[])).toEqual(['a']);
	});

	it('importAll rejects bad input and leaves data alone', () => {
		save(KEYS.progress, { keep: 1 });
		expect(typeof importAll('{"nope":1}')).toBe('string');
		expect(typeof importAll('not json')).toBe('string');
		expect(typeof importAll(JSON.stringify({ version: 1, data: { [KEYS.progress]: { x: 2 }, [KEYS.mySongs]: [{}] } }))).toBe('string');
		expect(JSON.parse(localStorage.getItem(KEYS.progress)!)).toEqual({ keep: 1 });
	});

	it('round-trips export and import', () => {
		save(KEYS.stage, { 'song-of-time': { channel: 3 } });
		save(KEYS.progress, { a: 1 });
		const json = exportAll();
		localStorage.clear();
		expect(importAll(json)).toBe(true);
		expect(JSON.parse(localStorage.getItem(KEYS.stage)!)).toEqual({ 'song-of-time': { channel: 3 } });
		expect(importAll(exportAll())).toBe(true);
	});
});
