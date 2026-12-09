import { describe, expect, it } from 'vitest';
import { StageFollower } from './follow';

// Nocturne of Shadow: B4(71), A4(69), A4(69), D4(62), B4(71), A4(69), F4(65)
const NOCTURNE = [71, 69, 69, 62, 71, 69, 65];

describe('StageFollower', () => {
	it('advances, looks ahead within window, ignores misses, and nudges safely', () => {
		const f = new StageFollower(NOCTURNE);
		expect(f.index).toBe(0);

		f.played(71);
		expect(f.index).toBe(1);

		// Match at position 3 (62) within lookahead 4 (1..4) -> jumps to 4
		f.played(62);
		expect(f.index).toBe(4);

		// Unmatched note is ignored
		f.played(77);
		expect(f.index).toBe(4);

		f.nudge(-1);
		expect(f.index).toBe(3);

		// Never exceeds length or goes below 0
		for (let i = 0; i < 10; i++) f.nudge(1);
		expect(f.index).toBe(NOCTURNE.length);

		f.reset();
		expect(f.index).toBe(0);
		f.nudge(-1);
		expect(f.index).toBe(0);
	});
});
