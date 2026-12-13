import { describe, expect, it } from 'vitest';
import { noteStyle, pitchSpread, staffRow } from './notestyle';

describe('noteStyle', () => {
	it('labels the five Zelda notes with their buttons', () => {
		expect(noteStyle(62).label).toBe('L');
		expect(noteStyle(65).label).toBe('R');
		expect(noteStyle(69).label).toBe('A');
		expect(noteStyle(71).label).toBe('Y');
		expect(noteStyle(74).label).toBe('X');
	});

	it('labels other notes by pitch class with a valid hex colour', () => {
		const s = noteStyle(60);
		expect(s.label).toBe('C');
		expect(s.color).toMatch(/^#[0-9a-f]{6}$/);
		expect(noteStyle(73).label).toBe('C#');
	});
});

describe('staffRow', () => {
	it('puts the staff notes on their lines', () => {
		expect([74, 71, 69, 65, 62].map(staffRow)).toEqual([0, 1, 2, 3, 4]);
	});

	it('interpolates between lines and extends past the staff', () => {
		expect(staffRow(72)).toBeCloseTo(2 / 3);
		expect(staffRow(77)).toBeLessThan(0);
		expect(staffRow(57)).toBeGreaterThan(4);
	});
});

describe('pitchSpread', () => {
	it('maps the written range to 0..1 and clamps', () => {
		expect(pitchSpread(57)).toBe(0);
		expect(pitchSpread(81)).toBe(1);
		expect(pitchSpread(40)).toBe(0);
		expect(pitchSpread(100)).toBe(1);
	});
});
