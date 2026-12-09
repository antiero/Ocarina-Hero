import { describe, it, expect } from 'vitest';
import { midiToHz, VOICES } from './voice';

describe('midiToHz', () => {
  it('maps A4 to 440 Hz', () => {
    expect(midiToHz(69)).toBe(440);
  });

  it('maps middle C to about 261.63 Hz', () => {
    expect(midiToHz(60)).toBeCloseTo(261.63, 2);
  });
});

describe('VOICES', () => {
  it('has the three voices in order', () => {
    expect(Object.keys(VOICES)).toEqual(['warm', 'glassy', 'bass']);
  });
});
