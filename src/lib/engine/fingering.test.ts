import { describe, it, expect } from 'vitest';
import { FINGERINGS, PIANO_FINGERINGS, PADS, PAD_BITS, lookup, primaryFingering, noteName, padsFromMask, type PadId } from './fingering';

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

  it('supports piano 1-finger scale with small_left sharp modifier', () => {
    expect(PIANO_FINGERINGS.length).toBe(19);
    // Right hand 1-5 = D4, F4, A4, B4, D5 (the 5 Zelda book notes)
    expect(lookup(maskOf(['right_thumb']), 'piano')?.midi).toBe(62);
    expect(lookup(maskOf(['right_index']), 'piano')?.midi).toBe(65);
    expect(lookup(maskOf(['right_middle']), 'piano')?.midi).toBe(69);
    expect(lookup(maskOf(['right_ring']), 'piano')?.midi).toBe(71);
    expect(lookup(maskOf(['right_pinky']), 'piano')?.midi).toBe(74);
    expect(lookup(maskOf(['small_left', 'right_thumb']), 'piano')?.midi).toBe(63);
    expect(primaryFingering(74, 'piano')?.pads).toEqual(new Set(['right_pinky']));
  });

  it('supports zelda 5-button mode and ignores left-hand grip pads', () => {
    expect(lookup(maskOf(['right_thumb']), 'zelda')?.midi).toBe(62);
    expect(lookup(maskOf(['left_index', 'left_thumb', 'right_thumb']), 'zelda')?.midi).toBe(62);
    expect(lookup(maskOf(['right_pinky']), 'zelda')?.midi).toBe(74);
    expect(primaryFingering(69, 'zelda')?.pads).toEqual(new Set(['right_middle']));
  });
});
