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

export function padsFromMask(mask: number): Set<PadId> {
  return new Set(PADS.filter((p) => (mask >> PAD_BITS[p]) & 1));
}

export function lookup(mask: number): Fingering | null {
  return BY_MASK.get(mask & 0xfff) ?? null;
}

export function primaryFingering(midi: number): Fingering | null {
  return FINGERINGS.find((f) => f.midi === midi) ?? null;
}

const NOTE_NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];

export function noteName(midi: number): string {
  return `${NOTE_NAMES[((midi % 12) + 12) % 12]}${Math.floor(midi / 12) - 1}`;
}
