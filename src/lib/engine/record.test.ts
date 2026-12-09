import { describe, expect, it } from 'vitest';
import { parseNoteText, quantize } from './record';

describe('quantize', () => {
	it('quantizes note durations and inserts rests for gaps >= half grid', () => {
		const out = quantize(
			[
				{ midi: 62, on: 0, off: 480 },
				{ midi: 65, on: 500, off: 990 },
				{ midi: 74, on: 1000, off: 2000 }
			],
			120,
			0.5
		);
		expect(out).toEqual([
			{ midi: 62, beats: 1 },
			{ midi: 65, beats: 1 },
			{ midi: 74, beats: 2 }
		]);

		const withRest = quantize(
			[
				{ midi: 62, on: 0, off: 500 },
				{ midi: 65, on: 1100, off: 1600 }
			],
			120,
			0.5
		);
		expect(withRest).toEqual([
			{ midi: 62, beats: 1 },
			{ midi: -1, beats: 1 },
			{ midi: 65, beats: 1 }
		]);
	});
});

describe('parseNoteText', () => {
	it('parses note names, octaves, beat suffixes, and rests', () => {
		expect(parseNoteText('D F D5')).toEqual([
			{ midi: 62, beats: 1 },
			{ midi: 65, beats: 1 },
			{ midi: 74, beats: 1 }
		]);
		expect(parseNoteText('A:2 B - C#:0.5 Bb3')).toEqual([
			{ midi: 69, beats: 2 },
			{ midi: 71, beats: 1 },
			{ midi: -1, beats: 1 },
			{ midi: 61, beats: 0.5 },
			{ midi: 58, beats: 1 }
		]);
	});

	it('returns an error naming the bad token', () => {
		const err = parseNoteText('D H F');
		expect(typeof err).toBe('string');
		expect(err).toContain('H');
	});
});
