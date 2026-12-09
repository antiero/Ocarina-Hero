import { describe, it, expect } from 'vitest';
import { prepareSample } from './sample';

const SR = 44100;

/** A decaying, slightly bright ocarina-ish tone with a little noise, like a real recording. */
function tone(seconds = 2, hz = 262.5): Float32Array {
  const x = new Float32Array(seconds * SR);
  let seed = 1;
  const noise = () => ((seed = (seed * 16807) % 2147483647) / 2147483647 - 0.5) * 0.004;
  for (let i = 0; i < x.length; i++) {
    const t = i / SR;
    const w = 2 * Math.PI * hz * t;
    x[i] = 0.08 * Math.exp(-0.8 * t) * (Math.sin(w) + 0.15 * Math.sin(2 * w + 0.4)) + noise();
  }
  return x;
}

const rms = (x: Float32Array, from: number, n: number) =>
  Math.sqrt(x.subarray(from, from + n).reduce((s, v) => s + v * v, 0) / n);

describe('prepareSample', () => {
  const src = tone();
  const copy = Float32Array.from(src);
  const p = prepareSample(src, SR);
  const s = Math.round(p.loopStart * SR);
  const e = Math.round(p.loopEnd * SR);

  it('leaves the input untouched and peak-normalises the output', () => {
    expect(src).toEqual(copy);
    expect(Math.max(...p.data.map(Math.abs))).toBeCloseTo(1, 5);
  });

  it('loops inside the steady stretch, starting on a rising zero crossing', () => {
    expect(p.loopStart).toBeGreaterThan(0.71);
    expect(p.loopStart).toBeLessThan(0.73);
    expect(p.loopEnd).toBeGreaterThan(0.86);
    expect(p.loopEnd).toBeLessThan(0.88);
    expect(p.data[s - 1]).toBeLessThan(0);
    expect(p.data[s]).toBeGreaterThanOrEqual(0);
    expect(p.data.length).toBe(e);
  });

  it('joins the loop end to the loop start without a step', () => {
    let maxStep = 0;
    for (let i = s + 1; i < e; i++) maxStep = Math.max(maxStep, Math.abs(p.data[i] - p.data[i - 1]));
    const seam = Math.abs(p.data[s] - p.data[e - 1]);
    expect(seam).toBeLessThan(maxStep * 1.2);
  });

  it('holds a steady level across the loop despite the decay', () => {
    const n = Math.round(0.03 * SR);
    const head = rms(p.data, s, n);
    const tail = rms(p.data, e - n, n);
    expect(Math.abs(tail / head - 1)).toBeLessThan(0.08);
  });
});
