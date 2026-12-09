/**
 * A generated stone-hall impulse response: a short pre-delay, a handful of hard
 * early reflections, then a dense noise tail that decays exponentially and
 * darkens as it goes, the way high frequencies die first in a big stone room.
 * Seeded, so every render of the hall is the same.
 */

export type StoneHallOptions = {
  /** Seconds for the tail to fall by 60 dB. */
  decay?: number;
  seed?: number;
};

const PRE_DELAY = 0.012;
const BUILD_UP = 0.035;
const EARLY_TAPS = 9;
const EARLY_SPAN = 0.085;
const BRIGHT_HZ = 9000;
const DARK_HZ = 2200;
const PEAK = 0.9;

function mulberry32(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function channel(sampleRate: number, decay: number, rand: () => number): Float32Array<ArrayBuffer> {
  const length = Math.ceil((PRE_DELAY + decay + 0.1) * sampleRate);
  const out = new Float32Array(length);
  const start = Math.floor(PRE_DELAY * sampleRate);
  const tailLen = length - start;
  const ln1000 = Math.log(1000); // 60 dB

  // Diffuse tail: noise, cosine build-up, exponential decay, lowpass that closes over time.
  let lp = 0;
  for (let i = 0; i < tailLen; i++) {
    const t = i / sampleRate;
    const env = Math.exp((-ln1000 * t) / decay);
    const build = t < BUILD_UP ? 0.5 - 0.5 * Math.cos((Math.PI * t) / BUILD_UP) : 1;
    const fc = DARK_HZ + (BRIGHT_HZ - DARK_HZ) * Math.exp((-3 * t) / decay);
    const a = 1 - Math.exp((-2 * Math.PI * fc) / sampleRate);
    lp += a * ((rand() * 2 - 1) - lp);
    out[start + i] = lp * env * build;
  }

  // Early reflections off hard walls: sparse, bright, falling with distance.
  for (let k = 0; k < EARLY_TAPS; k++) {
    const t = EARLY_SPAN * (0.08 + 0.92 * rand());
    const idx = start + Math.floor(t * sampleRate);
    const amp = (0.35 + 0.35 * rand()) * (1 - t / (EARLY_SPAN * 1.4)) * (rand() < 0.5 ? -1 : 1);
    out[idx] += amp;
  }

  // Taper the last 50 ms so the buffer ends on silence.
  const taper = Math.floor(0.05 * sampleRate);
  for (let i = 0; i < taper; i++) out[length - 1 - i] *= i / taper;

  return out;
}

/** The hall as raw stereo samples, peak-normalised. Pure, so it can be tested without Web Audio. */
export function stoneHallSamples(sampleRate: number, opts: StoneHallOptions = {}): [Float32Array<ArrayBuffer>, Float32Array<ArrayBuffer>] {
  const decay = opts.decay ?? 2.5;
  const rand = mulberry32(opts.seed ?? 0x0ca7);
  const left = channel(sampleRate, decay, rand);
  const right = channel(sampleRate, decay, rand);
  let peak = 0;
  for (const ch of [left, right]) for (const v of ch) peak = Math.max(peak, Math.abs(v));
  const g = peak > 0 ? PEAK / peak : 0;
  for (const ch of [left, right]) for (let i = 0; i < ch.length; i++) ch[i] *= g;
  return [left, right];
}

/** The hall as an AudioBuffer for a ConvolverNode on the given context. */
export function createStoneHall(ctx: BaseAudioContext, opts: StoneHallOptions = {}): AudioBuffer {
  const [left, right] = stoneHallSamples(ctx.sampleRate, opts);
  const buf = ctx.createBuffer(2, left.length, ctx.sampleRate);
  buf.copyToChannel(left, 0);
  buf.copyToChannel(right, 1);
  return buf;
}
