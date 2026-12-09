import { beforeEach, describe, expect, it } from 'vitest';
import { PAD_BITS, primaryFingering, type PadId } from './fingering';
import { learned, markLearned, padStates, PracticeRun } from './practice';
import { HORI_BOOK } from './songs';

function maskOf(pads: PadId[]): number {
	return pads.reduce((m, p) => m | (1 << PAD_BITS[p]), 0);
}

describe('padStates', () => {
	const highB = primaryFingering(71)!; // li lp lt rt

	it('marks target pads as cover when no pad is touched', () => {
		const states = padStates(highB, 0);
		expect(states.left_index).toBe('cover');
		expect(states.left_pinky).toBe('cover');
		expect(states.left_thumb).toBe('cover');
		expect(states.right_thumb).toBe('cover');
		expect(states.right_middle).toBeNull();
	});

	it('marks ok, need, and lift when pads are touched', () => {
		const mask = maskOf(['left_index', 'left_pinky', 'left_thumb', 'right_middle']);
		const states = padStates(highB, mask);
		expect(states.left_index).toBe('ok');
		expect(states.left_pinky).toBe('ok');
		expect(states.left_thumb).toBe('ok');
		expect(states.right_thumb).toBe('need');
		expect(states.right_middle).toBe('lift');
		expect(states.right_ring).toBeNull();
	});
});

describe('PracticeRun', () => {
	const storms = HORI_BOOK.find((s) => s.id === 'song-of-storms')!;

	it('advances on matching written pitch and tracks clean status', () => {
		const run = new PracticeRun(storms);
		expect(run.index).toBe(0);
		expect(run.clean).toBe(true);
		expect(run.done).toBe(false);
		expect(run.target()?.midi).toBe(62);

		expect(run.played(62)).toBe('advance');
		expect(run.index).toBe(1);

		expect(run.played(64)).toBe('wrong');
		expect(run.index).toBe(1);
		expect(run.clean).toBe(false);

		expect(run.played(65)).toBe('advance');
		expect(run.played(74)).toBe('advance');
		expect(run.played(62)).toBe('advance');
		expect(run.played(65)).toBe('advance');
		expect(run.played(74)).toBe('advance');

		expect(run.done).toBe(true);
		expect(run.target()).toBeNull();
		expect(run.played(62)).toBe('ignored');
		expect(run.clean).toBe(false);
	});

	it('remains clean when completed with no wrong notes', () => {
		const run = new PracticeRun(storms);
		for (const m of [62, 65, 74, 62, 65, 74]) {
			expect(run.played(m)).toBe('advance');
		}
		expect(run.done).toBe(true);
		expect(run.clean).toBe(true);
	});
});

describe('learned progress', () => {
	beforeEach(() => {
		localStorage.clear();
	});

	it('persists learned song ids', () => {
		expect(learned().size).toBe(0);
		markLearned('song-of-storms');
		markLearned('zeldas-lullaby');
		expect(learned()).toEqual(new Set(['song-of-storms', 'zeldas-lullaby']));
	});
});
