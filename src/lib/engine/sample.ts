/**
 * The sampled ocarina: one recorded C4, prepared once at decode time into a
 * click-free sustain loop, then pitch-shifted by playback rate like the OP-1 sampler.
 */

export const SAMPLE_URL = '/samples/ocarina-c4.wav';
/** The recording's base pitch: MIDI 60, the ocarina's written Low C. */
export const SAMPLE_HZ = 261.6254;

/**
 * The loop sits in the steadiest stretch of the tone. Before ~0.7 s the recording
 * has a 5–6 Hz swell that would pump if looped; 0.72–0.87 s holds level and pitch.
 */
const LOOP_FROM = 0.72;
const LOOP_TO = 0.87;
/** How far either side of LOOP_TO to look for the best-matching loop end. */
const SEARCH = 0.006;
const XFADE = 0.03;

export type PreparedSample = {
  /** Mono samples, peak-normalised to 1, ending at the loop end. */
  data: Float32Array<ArrayBuffer>;
  /** Loop points in seconds. */
  loopStart: number;
  loopEnd: number;
};

function risingZeroNear(x: Float32Array, i: number, span: number): number {
  for (let d = 0; d <= span; d++) {
    for (const j of [i + d, i - d]) if (j > 0 && j < x.length && x[j - 1] < 0 && x[j] >= 0) return j;
  }
  return i;
}

function rms(x: Float32Array, from: number, n: number): number {
  let s = 0;
  for (let i = 0; i < n; i++) s += x[from + i] ** 2;
  return Math.sqrt(s / n);
}

/**
 * Builds the sustain loop:
 * 1. loop start is the rising zero crossing nearest LOOP_FROM;
 * 2. loop end is the rising zero crossing near LOOP_TO whose lead-in best matches the
 *    lead-in to the loop start, so the waveforms line up in phase;
 * 3. a gentle linear gain tilt across the loop levels out the remaining decay;
 * 4. the last XFADE of the loop is crossfaded into the audio just before the loop start,
 *    so the jump from end to start lands on continuous material. The crossfade is
 *    equal-power corrected for the two segments' correlation: equal-power for unrelated
 *    material, and equal-gain (no +3 dB bump) for the in-phase material found in step 2.
 */
export function prepareSample(src: Float32Array, sampleRate: number): PreparedSample {
  const x = Float32Array.from(src);

  let peak = 0;
  for (const v of x) peak = Math.max(peak, Math.abs(v));
  if (peak > 0) for (let i = 0; i < x.length; i++) x[i] /= peak;

  const X = Math.round(XFADE * sampleRate);
  const start = risingZeroNear(x, Math.round(LOOP_FROM * sampleRate), Math.round(0.005 * sampleRate));

  // Candidate ends: rising zero crossings around LOOP_TO; keep the best phase match.
  const target = Math.round(LOOP_TO * sampleRate);
  const span = Math.round(SEARCH * sampleRate);
  const probe = Math.round(0.008 * sampleRate);
  let end = risingZeroNear(x, target, span);
  let best = Infinity;
  for (let j = target - span; j <= target + span; j++) {
    if (!(x[j - 1] < 0 && x[j] >= 0)) continue;
    let err = 0;
    for (let k = 1; k <= probe; k++) err += (x[j - k] - x[start - k]) ** 2;
    if (err < best) [best, end] = [err, j];
  }

  // Level out any decay across the loop: gain 1 at the start, rising to match at the end.
  const head = rms(x, start, X);
  const tail = rms(x, end - X, X);
  const tilt = tail > 0 ? head / tail : 1;
  for (let i = start; i < end; i++) x[i] *= 1 + ((tilt - 1) * (i - start)) / (end - start);

  // Correlation of the two segments being crossfaded.
  let sab = 0, saa = 0, sbb = 0;
  for (let i = 0; i < X; i++) {
    const a = x[end - X + i], b = x[start - X + i];
    sab += a * b; saa += a * a; sbb += b * b;
  }
  const r = saa > 0 && sbb > 0 ? Math.max(0, Math.min(1, sab / Math.sqrt(saa * sbb))) : 0;

  for (let i = 0; i < X; i++) {
    const th = ((i + 0.5) / X) * (Math.PI / 2);
    const a = Math.cos(th), b = Math.sin(th);
    x[end - X + i] = (a * x[end - X + i] + b * x[start - X + i]) / Math.sqrt(1 + 2 * r * a * b);
  }

  return { data: x.slice(0, end), loopStart: start / sampleRate, loopEnd: end / sampleRate };
}
