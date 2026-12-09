import { describe, expect, it } from 'vitest';
import { MotifWatcher } from './motif';

const STORMS = [62, 65, 74, 62, 65, 74];
const TIME = [69, 62, 65, 69, 62, 65];

describe('MotifWatcher', () => {
	it('fires once in once mode until re-armed', () => {
		const w = new MotifWatcher([{ id: 'song-of-storms', pitches: STORMS, mode: 'once' }]);

		let fired: string[] = [];
		STORMS.forEach((m, i) => {
			fired = w.played(m, i * 200);
			if (i < STORMS.length - 1) expect(fired).toEqual([]);
		});
		expect(fired).toEqual(['song-of-storms']);

		// Playing it again without re-arming fires nothing
		STORMS.forEach((m, i) => {
			expect(w.played(m, 2000 + i * 200)).toEqual([]);
		});

		// Re-arming allows it to fire again
		w.arm('song-of-storms');
		STORMS.forEach((m, i) => {
			fired = w.played(m, 4000 + i * 200);
		});
		expect(fired).toEqual(['song-of-storms']);
	});

	it('fires repeatedly in every mode with 400ms debounce', () => {
		const w = new MotifWatcher([{ id: 'song-of-storms', pitches: STORMS, mode: 'every' }]);

		let fired: string[] = [];
		STORMS.forEach((m, i) => {
			fired = w.played(m, i * 100);
		});
		expect(fired).toEqual(['song-of-storms']);

		STORMS.forEach((m, i) => {
			fired = w.played(m, 2000 + i * 100);
		});
		expect(fired).toEqual(['song-of-storms']);
	});

	it('does not fire overlapping matches that share notes', () => {
		const w = new MotifWatcher([{ id: 'repeat', pitches: [62, 65, 62, 65], mode: 'every' }]);
		expect(w.played(62, 0)).toEqual([]);
		expect(w.played(65, 500)).toEqual([]);
		expect(w.played(62, 1000)).toEqual([]);
		expect(w.played(65, 1500)).toEqual(['repeat']);
		// Next two notes [62, 65] share the previous [62, 65], so they must not fire
		expect(w.played(62, 2000)).toEqual([]);
		expect(w.played(65, 2500)).toEqual([]);
		// Two more notes [62, 65] complete a non-overlapping match
		expect(w.played(62, 3000)).toEqual([]);
		expect(w.played(65, 3500)).toEqual(['repeat']);
	});

	it('distinguishes overlapping motifs between songs and ignores wrong notes', () => {
		const w = new MotifWatcher([
			{ id: 'song-of-time', pitches: TIME, mode: 'once' },
			{ id: 'song-of-storms', pitches: STORMS, mode: 'once' }
		]);

		let allFired: string[] = [];
		TIME.forEach((m, i) => {
			allFired.push(...w.played(m, i * 150));
		});
		expect(allFired).toEqual(['song-of-time']);

		for (const m of [62, 65, 64, 74]) {
			expect(w.played(m, 3000)).toEqual([]);
		}
	});
});
