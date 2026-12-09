export type PadId =
  | 'left_index' | 'left_middle' | 'left_ring' | 'left_pinky' | 'small_left' | 'small_right'
  | 'right_index' | 'right_middle' | 'right_ring' | 'right_pinky' | 'left_thumb' | 'right_thumb';

export const PADS: readonly PadId[] = [
  'left_index', 'left_middle', 'left_ring', 'left_pinky', 'small_left', 'small_right',
  'right_index', 'right_middle', 'right_ring', 'right_pinky', 'left_thumb', 'right_thumb'
];

export const PAD_BITS: Record<PadId, number> = {
  small_right: 0, right_middle: 1, right_ring: 2, right_pinky: 3, right_thumb: 4, right_index: 5,
  small_left: 6, left_thumb: 7, left_index: 8, left_middle: 9, left_ring: 10, left_pinky: 11
};

export const PAD_LABEL: Record<PadId, string> = {
  left_index: 'left index', left_middle: 'left middle', left_ring: 'left ring', left_pinky: 'left pinky',
  small_left: 'small left', small_right: 'small right',
  right_index: 'right index', right_middle: 'right middle', right_ring: 'right ring', right_pinky: 'right pinky',
  left_thumb: 'left thumb', right_thumb: 'right thumb'
};

export type FingeringMode = 'hori' | 'piano' | 'zelda';

export type Fingering = {
  name: string;
  midi: number;
  pads: ReadonlySet<PadId>;
  tag: '' | 'alt' | 'new' | 'soprano';
};

const SHORT: Record<string, PadId> = {
  li: 'left_index', lm: 'left_middle', lr: 'left_ring', lp: 'left_pinky', ls: 'small_left', rs: 'small_right',
  ri: 'right_index', rm: 'right_middle', rr: 'right_ring', rp: 'right_pinky', lt: 'left_thumb', rt: 'right_thumb'
};
const ALL = Object.keys(SHORT);
const allBut = (...open: string[]) => ALL.filter((p) => !open.includes(p)).join(' ');

// HORI NSX-261 chart, firmware 0.77. Pads listed are COVERED. Low C = MIDI 60.
const RAW: [string, number, string, Fingering['tag']?][] = [
  ['LowA', 57, allBut()],
  ['LowA#', 58, allBut('rs')],
  ['LowB', 59, allBut('ls')],
  ['LowC', 60, allBut('ls', 'rs')],
  ['LowC#', 61, allBut('ls', 'rp')],
  ['LowD', 62, allBut('ls', 'rs', 'rp')],
  ['LowD#', 63, allBut('ls', 'rr', 'rp'), 'new'],
  ['LowD#', 63, allBut('ls', 'rs', 'rr'), 'alt'],
  ['LowE', 64, allBut('ls', 'rs', 'rr', 'rp')],
  ['LowF', 65, 'li lm lr lp ri lt rt'],
  ['LowF#', 66, 'li lm lr lp rr lt rt'],
  ['LowG', 67, 'li lm lr lp lt rt'],
  ['LowG#', 68, 'li lm lp rr lt rt'],
  ['HighA', 69, 'li lm lp lt rt'],
  ['HighA#', 70, 'li lp rr lt rt'],
  ['HighB', 71, 'li lp lt rt'],
  ['HighC', 72, 'lp lt rt'],
  ['HighC#', 73, 'lp rr rt'],
  ['HighD', 74, 'lp rt'],
  ['HighD#', 75, 'lp rr', 'new'],
  ['HighD#', 75, 'rr rt', 'alt'],
  ['HighD#', 75, 'rt', 'alt'],
  ['HighE', 76, 'lp'],
  ['HighF', 77, ''],
  ['HighF#', 78, 'rp', 'soprano'],
  ['HighG', 79, 'rm rr rp', 'soprano'],
  ['HighG#', 80, 'ri rm rr', 'soprano'],
  ['High2A', 81, 'rm rr', 'soprano']
];

export const FINGERINGS: readonly Fingering[] = RAW.map(([name, midi, pads, tag]) => ({
  name,
  midi,
  pads: new Set(pads.split(' ').filter(Boolean).map((s) => SHORT[s])),
  tag: tag ?? ''
}));

function maskOfPads(pads: ReadonlySet<PadId>): number {
  let m = 0;
  for (const p of pads) m |= 1 << PAD_BITS[p];
  return m;
}

const BY_MASK = new Map<number, Fingering>(FINGERINGS.map((f) => [maskOfPads(f.pads), f]));

// Right hand 1-5 plays the 5 Zelda book notes (D4, F4, A4, B4, D5) in order;
// left hand + small_right fill in the rest of the scale, small_left = sharp (#).
const PIANO_RAW: [string, number, string][] = [
  ['LowC', 60, 'li'],
  ['LowC#', 61, 'ls li'],
  ['LowD', 62, 'rt'],
  ['LowD#', 63, 'ls rt'],
  ['LowE', 64, 'lm'],
  ['LowF', 65, 'ri'],
  ['LowF#', 66, 'ls ri'],
  ['LowG', 67, 'lr'],
  ['LowG#', 68, 'ls lr'],
  ['HighA', 69, 'rm'],
  ['HighA#', 70, 'ls rm'],
  ['HighB', 71, 'rr'],
  ['HighC', 72, 'lp'],
  ['HighC#', 73, 'ls lp'],
  ['HighD', 74, 'rp'],
  ['HighD#', 75, 'ls rp'],
  ['HighE', 76, 'lt'],
  ['HighF', 77, 'rs'],
  ['HighF#', 78, 'ls rs']
];

export const PIANO_FINGERINGS: readonly Fingering[] = PIANO_RAW.map(([name, midi, pads]) => ({
  name,
  midi,
  pads: new Set(pads.split(' ').filter(Boolean).map((s) => SHORT[s])),
  tag: ''
}));

const PIANO_BY_MASK = new Map<number, Fingering>(
  PIANO_FINGERINGS.map((f) => [maskOfPads(f.pads), f])
);

const ZELDA_RAW: [string, number, string][] = [
  ['LowD', 62, 'rt'],
  ['LowF', 65, 'ri'],
  ['HighA', 69, 'rm'],
  ['HighB', 71, 'rr'],
  ['HighD', 74, 'rp']
];

export const ZELDA_FINGERINGS: readonly Fingering[] = ZELDA_RAW.map(([name, midi, pads]) => ({
  name,
  midi,
  pads: new Set(pads.split(' ').filter(Boolean).map((s) => SHORT[s])),
  tag: ''
}));

export const ZELDA_PADS: ReadonlySet<PadId> = new Set([
  'right_thumb',
  'right_index',
  'right_middle',
  'right_ring',
  'right_pinky'
]);

const ZELDA_MASK = maskOfPads(ZELDA_PADS);
const ZELDA_BY_MASK = new Map<number, Fingering>(
  ZELDA_FINGERINGS.map((f) => [maskOfPads(f.pads), f])
);

export function hasActivePad(mask: number, mode: FingeringMode = 'hori'): boolean {
  return (mask & (mode === 'zelda' ? ZELDA_MASK : 0xfff)) !== 0;
}

export function padsFromMask(mask: number): Set<PadId> {
  return new Set(PADS.filter((p) => (mask >> PAD_BITS[p]) & 1));
}

export function lookup(mask: number, mode: FingeringMode = 'hori'): Fingering | null {
  if (mode === 'zelda') return ZELDA_BY_MASK.get(mask & ZELDA_MASK) ?? null;
  const table = mode === 'piano' ? PIANO_BY_MASK : BY_MASK;
  return table.get(mask & 0xfff) ?? null;
}

export function primaryFingering(midi: number, mode: FingeringMode = 'hori'): Fingering | null {
  const list =
    mode === 'zelda' ? ZELDA_FINGERINGS : mode === 'piano' ? PIANO_FINGERINGS : FINGERINGS;
  return list.find((f) => f.midi === midi) ?? null;
}

const NOTE_NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];

export function noteName(midi: number): string {
  return `${NOTE_NAMES[((midi % 12) + 12) % 12]}${Math.floor(midi / 12) - 1}`;
}
