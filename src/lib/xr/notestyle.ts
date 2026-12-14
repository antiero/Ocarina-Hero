import { noteName, zeldaButton } from '../engine/fingering';

/**
 * Glow colours for the five Zelda-mode notes. They are lighter takes on the
 * NoteLane staff colours, so they still read against real-world passthrough.
 */
export const ZELDA_GLOW: Record<'L' | 'R' | 'A' | 'Y' | 'X', string> = {
	X: '#6f9bff',
	Y: '#f3d27a',
	A: '#5fdc9a',
	R: '#ff7466',
	L: '#b08cff'
};

/** Staff rows, top to bottom, like NoteLane: D5, B4, A4, F4, D4. */
export const STAFF_ROWS = [74, 71, 69, 65, 62] as const;

export type NoteStyle = {
	/** Glyph text: the Zelda button, or the note name. */
	label: string;
	/** CSS hex colour of the glow. */
	color: string;
};

function hslHex(h: number, s: number, l: number): string {
	const a = s * Math.min(l, 1 - l);
	const f = (n: number) => {
		const k = (n + h / 30) % 12;
		const c = l - a * Math.max(-1, Math.min(k - 3, 9 - k, 1));
		return Math.round(c * 255)
			.toString(16)
			.padStart(2, '0');
	};
	return `#${f(0)}${f(8)}${f(4)}`;
}

export function noteStyle(midi: number): NoteStyle {
	const btn = zeldaButton(midi);
	if (btn) return { label: btn, color: ZELDA_GLOW[btn] };
	// Other pitches walk the hue wheel by pitch class, kept warm and bright.
	const pc = ((midi % 12) + 12) % 12;
	return { label: noteName(midi).replace(/-?\d+$/, ''), color: hslHex((pc * 30 + 40) % 360, 0.85, 0.68) };
}

/**
 * Vertical staff position for a pitch, in row units: 0 is the top line (D5),
 * 4 the bottom line (D4). Pitches between rows interpolate; pitches outside
 * the staff extend the nearest segment's slope.
 */
export function staffRow(midi: number): number {
	const rows = STAFF_ROWS;
	if (midi > rows[0]) return (rows[0] - midi) / (rows[0] - rows[1]);
	for (let i = 0; i < rows.length - 1; i++) {
		const hi = rows[i];
		const lo = rows[i + 1];
		if (midi <= hi && midi >= lo) return i + (hi - midi) / (hi - lo);
	}
	const last = rows.length - 1;
	return last + (rows[last] - midi) / (rows[last - 1] - rows[last]);
}

/** 0..1 across the ocarina's written range (A3..A5), clamped. */
export function pitchSpread(midi: number): number {
	return Math.max(0, Math.min(1, (midi - 57) / (81 - 57)));
}
