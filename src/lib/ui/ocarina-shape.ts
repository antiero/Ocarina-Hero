import type { PadId } from '#lib/engine/fingering.ts';

/**
 * The ocarina drawing shared by the Ocarina component and the AR pad guide,
 * in a 140 × 84 viewBox.
 */
export const OCARINA_VIEWBOX = { w: 140, h: 84 } as const;

export const OCARINA_BODY_PATH = 'M8 34 C8 12 40 6 70 8 C100 10 128 18 134 30 C128 40 100 52 70 58 C40 62 8 56 8 34Z';
export const OCARINA_MOUTH_PATH = 'M30 56 L38 80 L54 80 L60 54Z';
export const OCARINA_SHINE_PATH = 'M18 22 C34 12 70 10 100 16';

export type PadGeom = { id: PadId; cx: number; cy: number; r: number; finger: string; zelda: string };

export const PADS_GEOM: readonly PadGeom[] = [
	{ id: 'left_index', cx: 24, cy: 30, r: 7, finger: '2', zelda: 'Y' },
	{ id: 'left_middle', cx: 40, cy: 26, r: 7, finger: '3', zelda: 'X' },
	{ id: 'left_ring', cx: 56, cy: 22, r: 7, finger: '4', zelda: 'A' },
	{ id: 'left_pinky', cx: 69, cy: 15, r: 4.5, finger: '5', zelda: 'R' },
	{ id: 'small_left', cx: 42, cy: 40, r: 4.5, finger: '3', zelda: 'L' },
	{ id: 'right_index', cx: 80, cy: 44, r: 6.5, finger: '2', zelda: 'Y' },
	{ id: 'small_right', cx: 81, cy: 29, r: 4.5, finger: '2', zelda: 'L' },
	{ id: 'right_middle', cx: 92, cy: 38, r: 6, finger: '3', zelda: 'X' },
	{ id: 'right_ring', cx: 104, cy: 33, r: 6, finger: '4', zelda: 'A' },
	{ id: 'right_pinky', cx: 116, cy: 28, r: 6, finger: '5', zelda: 'R' },
	{ id: 'left_thumb', cx: 22, cy: 70, r: 6, finger: '1', zelda: '−' },
	{ id: 'right_thumb', cx: 64, cy: 70, r: 6, finger: '1', zelda: '+' }
];
