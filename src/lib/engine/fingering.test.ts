import { describe, it, expect } from 'vitest';
import { FINGERINGS, PADS, PAD_BITS, lookup, primaryFingering, noteName, padsFromMask, type PadId } from './fingering';

const maskOf = (pads: PadId[]) => pads.reduce((m, p) => m | (1 << PAD_BITS[p]), 0);
const byName = (name: string, midi: number) => FINGERINGS.find((f) => f.name === name && f.midi === midi)!;
const sorted = (s: ReadonlySet<PadId>) => [...s].sort();

describe('fingering table', () => {
  it('has 28 entries with unique masks', () => {
    expect(FINGERINGS.length).toBe(28);
    const masks = new Set(FINGERINGS.map((f) => maskOf([...f.pads])));
    expect(masks.size).toBe(28);
  });

  it('matches the chart spot checks', () => {
    expect(sorted(byName('LowA', 57).pads)).toEqual([...PADS].sort());
    expect(sorted(byName('LowC', 60).pads)).toEqual(
      PADS.filter((p) => p !== 'small_left' && p !== 'small_right').sort()
    );
    expect(sorted(byName('HighB', 71).pads)).toEqual(['left_index', 'left_pinky', 'left_thumb', 'right_thumb']);
    expect(sorted(byName('HighD', 74).pads)).toEqual(['left_pinky', 'right_thumb']);
    expect(byName('HighF', 77).pads.size).toBe(0);
    expect(sorted(byName('High2A', 81).pads)).toEqual(['right_middle', 'right_ring']);
  });

  it('looks up by mask', () => {
    expect(lookup(maskOf(['left_pinky', 'right_thumb']))?.name).toBe('HighD');
    expect(lookup(maskOf(['right_middle']))).toBeNull();
  });

  it('decodes masks to pads', () => {
    expect(sorted(padsFromMask(maskOf(['left_pinky', 'small_right'])))).toEqual(['left_pinky', 'small_right']);
  });

  it('returns the first fingering for a pitch', () => {
    expect(primaryFingering(75)?.tag).toBe('new');
    expect(primaryFingering(40)).toBeNull();
  });

  it('names notes', () => {
    expect(noteName(60)).toBe('C4');
    expect(noteName(58)).toBe('A#3');
  });
});
