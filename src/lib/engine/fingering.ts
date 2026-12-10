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

export type FingeringMode = 'hori' | 'zelda';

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

const ZELDA_NOTES: { btn: 'L' | 'R' | 'A' | 'Y' | 'X'; midi: number; name: string; pads: [PadId, PadId] }[] = [
  { btn: 'L', midi: 62, name: 'LowD', pads: ['small_left', 'small_right'] },
  { btn: 'R', midi: 65, name: 'LowF', pads: ['left_pinky', 'right_pinky'] },
  { btn: 'A', midi: 69, name: 'HighA', pads: ['left_ring', 'right_ring'] },
  { btn: 'Y', midi: 71, name: 'HighB', pads: ['left_index', 'right_index'] },
  { btn: 'X', midi: 74, name: 'HighD', pads: ['left_middle', 'right_middle'] }
];

export const ZELDA_FINGERINGS: readonly Fingering[] = ZELDA_NOTES.map((z) => ({
  name: z.name,
  midi: z.midi,
  pads: new Set(z.pads),
  tag: ''
}));

export const ZELDA_PADS: ReadonlySet<PadId> = new Set(PADS);

const ZELDA_NOTE_MASK = ZELDA_NOTES.reduce(
  (m, z) => m | (1 << PAD_BITS[z.pads[0]]) | (1 << PAD_BITS[z.pads[1]]),
  0
);

export function zeldaButton(midi: number): 'L' | 'R' | 'A' | 'Y' | 'X' | null {
  return ZELDA_NOTES.find((z) => z.midi === midi)?.btn ?? null;
}

export function hasActivePad(mask: number, mode: FingeringMode = 'hori'): boolean {
  return (mask & (mode === 'zelda' ? ZELDA_NOTE_MASK : 0xfff)) !== 0;
}

export function padsFromMask(mask: number): Set<PadId> {
  return new Set(PADS.filter((p) => (mask >> PAD_BITS[p]) & 1));
}

const ZELDA_CACHE = new Map<string, Fingering>();

export function lookup(mask: number, mode: FingeringMode = 'hori'): Fingering | null {
  if (mode === 'zelda') {
    const active = ZELDA_NOTES.filter(
      (z) => ((mask >> PAD_BITS[z.pads[0]]) & 1) !== 0 || ((mask >> PAD_BITS[z.pads[1]]) & 1) !== 0
    );
    if (active.length !== 1) return null;
    const base = active[0];
    const down = (mask >> PAD_BITS.left_thumb) & 1;
    const up = (mask >> PAD_BITS.right_thumb) & 1;
    const key = `${base.midi}:${down}:${up}`;
    let cached = ZELDA_CACHE.get(key);
    if (!cached) {
      const midi = base.midi + up - down;
      const pads = new Set<PadId>(base.pads);
      if (down) pads.add('left_thumb');
      if (up) pads.add('right_thumb');
      cached = { name: noteName(midi), midi, pads, tag: '' };
      ZELDA_CACHE.set(key, cached);
    }
    return cached;
  }
  return BY_MASK.get(mask & 0xfff) ?? null;
}

export function primaryFingering(midi: number, mode: FingeringMode = 'hori'): Fingering | null {
  const list = mode === 'zelda' ? ZELDA_FINGERINGS : FINGERINGS;
  return list.find((f) => f.midi === midi) ?? null;
}

const NOTE_NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];

export function noteName(midi: number): string {
  return `${NOTE_NAMES[((midi % 12) + 12) % 12]}${Math.floor(midi / 12) - 1}`;
}
