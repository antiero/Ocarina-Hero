import type { NoteEvent } from './performer';
import { createStoneHall } from './reverb';
import { prepareSample, SAMPLE_HZ, SAMPLE_URL } from './sample';

export type VoiceId = 'sample' | 'warm' | 'glassy' | 'bass';

type Partial = { type: OscillatorType; ratio: number; gain: number; detune?: number };
/** A partial struck at the attack that rings away on its own: the "bell" in a voice. */
type Strike = { ratio: number; gain: number; decay: number };

type CommonPreset = {
  /** Octaves added to the written pitch. */
  octave: number;
  /** Peak note level at full velocity. */
  level: number;
  /** Lowpass cutoff over the whole note, Hz. */
  tone: number;
  /** Seconds to full level. */
  attack: number;
  /** Seconds from note-off to silence. */
  release: number;
  /** Delayed vibrato: rate Hz, depth ±cents, seconds before it starts, seconds to fade in. */
  vibrato: { rate: number; cents: number; delay: number; fade: number };
  /** Reverb wet mix, 0..1. */
  wet: number;
};

export type SynthPreset = CommonPreset & {
  kind: 'synth';
  partials: Partial[];
  strikes: Strike[];
  /** Filtered-noise breath: sustained level, the "chiff" puff at onset, and its band. */
  breath: { level: number; chiff: number; ratio: number; q: number };
};

/** The recorded ocarina, looped while held and pitch-shifted by playback rate. */
export type SamplePreset = CommonPreset & { kind: 'sample' };

export type VoicePreset = SynthPreset | SamplePreset;

export const VOICES: { sample: SamplePreset; warm: SynthPreset; glassy: SynthPreset; bass: SynthPreset } = {
  sample: {
    kind: 'sample',
    octave: 0,
    level: 0.6,
    tone: 12000,
    attack: 0.004,
    release: 0.13,
    vibrato: { rate: 5, cents: 10, delay: 0.25, fade: 0.35 },
    wet: 0.25
  },
  warm: {
    kind: 'synth',
    octave: 0,
    level: 0.3,
    partials: [
      { type: 'sine', ratio: 1, gain: 1 },
      { type: 'triangle', ratio: 1, gain: 0.22, detune: 3 },
      { type: 'sine', ratio: 2, gain: 0.04 }
    ],
    strikes: [],
    breath: { level: 0.05, chiff: 0.22, ratio: 2.5, q: 0.8 },
    tone: 3200,
    attack: 0.04,
    release: 0.13,
    vibrato: { rate: 5, cents: 12, delay: 0.25, fade: 0.35 },
    wet: 0.25
  },
  glassy: {
    kind: 'synth',
    octave: 0,
    level: 0.27,
    partials: [
      { type: 'sine', ratio: 1, gain: 1 },
      { type: 'sine', ratio: 2, gain: 0.12, detune: -2 },
      { type: 'sine', ratio: 3, gain: 0.03 }
    ],
    strikes: [
      { ratio: 2, gain: 0.35, decay: 0.6 },
      { ratio: 4.2, gain: 0.12, decay: 0.25 },
      { ratio: 6.8, gain: 0.05, decay: 0.1 }
    ],
    breath: { level: 0.015, chiff: 0.08, ratio: 3, q: 1.2 },
    tone: 6000,
    attack: 0.006,
    release: 0.15,
    vibrato: { rate: 5, cents: 8, delay: 0.3, fade: 0.4 },
    wet: 0.3
  },
  bass: {
    kind: 'synth',
    octave: -1,
    level: 0.26,
    partials: [
      { type: 'sine', ratio: 1, gain: 1 },
      { type: 'triangle', ratio: 1, gain: 0.3 },
      { type: 'sine', ratio: 2, gain: 0.12 }
    ],
    strikes: [],
    breath: { level: 0.03, chiff: 0.12, ratio: 3, q: 0.7 },
    tone: 1400,
    attack: 0.05,
    release: 0.12,
    vibrato: { rate: 4.6, cents: 7, delay: 0.3, fade: 0.4 },
    wet: 0.2
  }
};

export interface OcarinaVoice {
  resume(): Promise<void>;
  play(e: NoteEvent): void;
  stop(): void;
  setVoice(id: VoiceId): void;
  setEnabled(on: boolean): void;
  setVolume(v: number): void;
  chime(kind: 'learned' | 'motif'): void;
  playAt(midi: number, whenSec: number, durSec: number, gain?: number): void;
}

export function midiToHz(midi: number): number {
  return 440 * 2 ** ((midi - 69) / 12);
}

const GLIDE = 0.032;
const STOP_RELEASE = 0.03;
const MUTE_TAU = 0.025;
const PARAM_TAU = 0.03;
/** Sources stop this long after their envelope reaches zero. */
const STOP_MARGIN = 0.05;

/** Chimes: rising, soft bell notes, original intervals. [midi offsets from root, spacing s, root]. */
const CHIMES = {
  learned: { notes: [0, 7, 12, 16], spacing: 0.085, root: 74 }, // D5 A5 D6 F#6
  motif: { notes: [0, 4, 9], spacing: 0.07, root: 79 } // G5 B5 E6
} as const;
const CHIME_LEVEL = 0.16;
const CHIME_RING = 1.6;

type Note = {
  preset: VoicePreset;
  midi: number;
  pitch: { param: AudioParam; ratio: number }[];
  /** The note's own envelope: attack, then hold. */
  env: GainNode;
  /** 1 until release, then ramps to 0. Kept apart from `env` so the release always has an exact anchor. */
  gate: GainNode;
  /** Synth voices only. */
  breath: GainNode | null;
  depth: GainNode;
  sources: AudioScheduledSourceNode[];
  nodes: AudioNode[];
  /** Context times of the scheduled release, once there is one. */
  releaseAt: number | null;
  silentAt: number | null;
};

/**
 * Freezes a param at its value at `t`, dropping later events. Only follow it with
 * setTargetAtTime: a linear ramp after it would start from the previous event's time
 * whenever no automation was running at `t`, and jump.
 */
function hold(p: AudioParam, t: number) {
  if (typeof p.cancelAndHoldAtTime === 'function') p.cancelAndHoldAtTime(t);
  else {
    p.cancelScheduledValues(t);
    p.setValueAtTime(p.value, t);
  }
}

function noiseBuffer(ctx: BaseAudioContext): AudioBuffer {
  const len = Math.floor(ctx.sampleRate * 2);
  const buf = ctx.createBuffer(1, len, ctx.sampleRate);
  const d = buf.getChannelData(0);
  for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
  return buf;
}

type Graph = {
  ctx: BaseAudioContext;
  master: GainNode;
  voiceBus: GainNode;
  voiceDry: GainNode;
  voiceWet: GainNode;
  chimeBus: GainNode;
  noise: AudioBuffer;
};

function buildGraph(ctx: BaseAudioContext, preset: VoicePreset, level: number): Graph {
  const master = new GainNode(ctx, { gain: level });
  master.connect(ctx.destination);

  const hall = new ConvolverNode(ctx, { buffer: createStoneHall(ctx) });
  hall.connect(master);

  const voiceBus = new GainNode(ctx);
  const voiceDry = new GainNode(ctx, { gain: 1 - preset.wet });
  const voiceWet = new GainNode(ctx, { gain: preset.wet });
  voiceBus.connect(voiceDry).connect(master);
  voiceBus.connect(voiceWet).connect(hall);

  const chimeBus = new GainNode(ctx);
  chimeBus.connect(new GainNode(ctx, { gain: 0.6 })).connect(master);
  chimeBus.connect(new GainNode(ctx, { gain: 0.55 })).connect(hall);

  return { ctx, master, voiceBus, voiceDry, voiceWet, chimeBus, noise: noiseBuffer(ctx) };
}

export function createVoice(given?: BaseAudioContext, sampleUrl = SAMPLE_URL): OcarinaVoice {
  let ctx: BaseAudioContext | null = given ?? null;
  let graph: Graph | null = null;
  let preset: VoicePreset = VOICES.sample;
  let sample: { buffer: AudioBuffer; loopStart: number; loopEnd: number } | null = null;
  let loading: Promise<void> | null = null;
  let enabled = true;
  let volume = 1;
  let current: Note | null = null;
  const live = new Set<Note>();

  const isRealtime = (c: BaseAudioContext): c is AudioContext =>
    typeof AudioContext !== 'undefined' && c instanceof AudioContext;

  function ensure(): Graph | null {
    if (graph) return graph;
    if (!ctx) {
      if (typeof AudioContext === 'undefined') return null;
      ctx = new AudioContext({ latencyHint: 'interactive' });
    }
    graph = buildGraph(ctx, preset, enabled ? volume : 0);
    loading = loadSample(graph.ctx);
    return graph;
  }

  async function loadSample(c: BaseAudioContext): Promise<void> {
    try {
      const res = await fetch(sampleUrl);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const decoded = await c.decodeAudioData(await res.arrayBuffer());
      const prep = prepareSample(decoded.getChannelData(0), decoded.sampleRate);
      const buffer = c.createBuffer(1, prep.data.length, decoded.sampleRate);
      buffer.copyToChannel(prep.data, 0);
      sample = { buffer, loopStart: prep.loopStart, loopEnd: prep.loopEnd };
    } catch (err) {
      console.warn('Ocarina sample failed to load; using the warm voice.', err);
    }
  }

  /** The preset a new note uses: the sample voice plays the warm synth until it has loaded. */
  function active(): VoicePreset {
    return preset.kind === 'sample' && !sample ? VOICES.warm : preset;
  }

  function wake(g: Graph) {
    if (isRealtime(g.ctx) && g.ctx.state === 'suspended') g.ctx.resume().catch(() => {});
  }

  function setMaster(g: Graph) {
    const t = g.ctx.currentTime;
    hold(g.master.gain, t);
    g.master.gain.setTargetAtTime(enabled ? volume : 0, t, MUTE_TAU);
  }

  /** Builds one note's nodes and schedules its attack at t0. */
  function startNote(g: Graph, p: VoicePreset, midi: number, peak: number, t0: number): Note {
    const { ctx } = g;
    const hz = midiToHz(midi + 12 * p.octave);
    const nodes: AudioNode[] = [];
    const sources: AudioScheduledSourceNode[] = [];
    const pitch: Note['pitch'] = [];

    const env = new GainNode(ctx, { gain: 0 });
    const gate = new GainNode(ctx, { gain: 1 });
    const tone = new BiquadFilterNode(ctx, { type: 'lowpass', frequency: p.tone, Q: 0.5 });
    const sum = new GainNode(ctx);
    sum.connect(tone).connect(env).connect(gate).connect(g.voiceBus);
    nodes.push(env, gate, tone, sum);

    // Delayed vibrato on detune, shared by every pitched part.
    const lfo = new OscillatorNode(ctx, { type: 'sine', frequency: p.vibrato.rate * (0.96 + 0.08 * Math.random()) });
    const depth = new GainNode(ctx, { gain: 0 });
    lfo.connect(depth);
    sources.push(lfo);
    nodes.push(depth);
    vibratoIn(depth, p, t0);

    let breath: GainNode | null = null;
    if (p.kind === 'sample' && sample) {
      const src = new AudioBufferSourceNode(ctx, {
        buffer: sample.buffer,
        loop: true,
        loopStart: sample.loopStart,
        loopEnd: sample.loopEnd,
        playbackRate: hz / SAMPLE_HZ
      });
      src.connect(sum);
      depth.connect(src.detune);
      pitch.push({ param: src.playbackRate, ratio: 1 / SAMPLE_HZ });
      sources.push(src);
    } else if (p.kind === 'synth') {
      breath = synthParts(g, p, hz, t0, sum, depth, pitch, sources, nodes);
    }

    env.gain.setValueAtTime(0, t0);
    env.gain.linearRampToValueAtTime(peak * p.level, t0 + p.attack);

    for (const src of sources) {
      if (src instanceof AudioBufferSourceNode && src.buffer === g.noise) {
        src.start(t0, Math.random() * (g.noise.duration - 0.1));
      } else src.start(t0);
    }

    const note: Note = { preset: p, midi, pitch, env, gate, breath, depth, sources, nodes, releaseAt: null, silentAt: null };
    live.add(note);
    sources[0].onended = () => {
      live.delete(note);
      for (const n of [...sources, ...nodes]) n.disconnect();
    };
    return note;
  }

  /** Oscillators, struck partials and breath for a synth voice. Returns the breath gain. */
  function synthParts(
    g: Graph,
    p: SynthPreset,
    hz: number,
    t0: number,
    sum: GainNode,
    depth: GainNode,
    pitch: Note['pitch'],
    sources: AudioScheduledSourceNode[],
    nodes: AudioNode[]
  ): GainNode {
    const { ctx } = g;
    for (const part of p.partials) {
      const osc = new OscillatorNode(ctx, { type: part.type, frequency: hz * part.ratio, detune: part.detune ?? 0 });
      const gain = new GainNode(ctx, { gain: part.gain });
      osc.connect(gain).connect(sum);
      depth.connect(osc.detune);
      pitch.push({ param: osc.frequency, ratio: part.ratio });
      sources.push(osc);
      nodes.push(gain);
    }

    for (const s of p.strikes) {
      const osc = new OscillatorNode(ctx, { type: 'sine', frequency: hz * s.ratio });
      const gain = new GainNode(ctx, { gain: 0 });
      osc.connect(gain).connect(sum);
      depth.connect(osc.detune);
      gain.gain.setValueAtTime(0, t0);
      gain.gain.linearRampToValueAtTime(s.gain, t0 + 0.003);
      gain.gain.exponentialRampToValueAtTime(s.gain * 0.001, t0 + 0.003 + s.decay * 3);
      pitch.push({ param: osc.frequency, ratio: s.ratio });
      sources.push(osc);
      nodes.push(gain);
    }

    // Breath: looped noise through a band that tracks the pitch, with a puff at onset.
    const noise = new AudioBufferSourceNode(ctx, { buffer: g.noise, loop: true });
    const band = new BiquadFilterNode(ctx, { type: 'bandpass', frequency: hz * p.breath.ratio, Q: p.breath.q });
    const breath = new GainNode(ctx, { gain: 0 });
    noise.connect(band).connect(breath).connect(sum);
    pitch.push({ param: band.frequency, ratio: p.breath.ratio });
    sources.push(noise);
    nodes.push(band, breath);
    breath.gain.setValueAtTime(0, t0);
    breath.gain.linearRampToValueAtTime(p.breath.level + p.breath.chiff, t0 + 0.01);
    breath.gain.setTargetAtTime(p.breath.level, t0 + 0.01, 0.04);
    return breath;
  }

  function vibratoIn(depth: GainNode, p: VoicePreset, t: number) {
    const v = p.vibrato;
    depth.gain.setValueAtTime(0, t + v.delay);
    depth.gain.linearRampToValueAtTime(v.cents, t + v.delay + v.fade);
  }

  /** Moves a sounding note to a new pitch without retriggering its attack. */
  function glide(n: Note, midi: number, t: number) {
    const hz = midiToHz(midi + 12 * n.preset.octave);
    for (const { param, ratio } of n.pitch) {
      hold(param, t);
      param.setTargetAtTime(hz * ratio, t, GLIDE / 3);
    }
    // A soft breath articulation, and the vibrato settles and blooms again on the new note.
    if (n.breath && n.preset.kind === 'synth') {
      const b = n.preset.breath;
      hold(n.breath.gain, t);
      n.breath.gain.setTargetAtTime(b.level + b.chiff * 0.3, t, 0.004);
      n.breath.gain.setTargetAtTime(b.level, t + 0.015, 0.04);
    }
    hold(n.depth.gain, t);
    n.depth.gain.setTargetAtTime(0, t, GLIDE / 3);
    vibratoIn(n.depth, n.preset, t);
    n.midi = midi;
  }

  /** Ramps the note to silence from `t` over `dur`, or sooner if it is already releasing. */
  function release(n: Note, t: number, dur: number) {
    const end = t + dur;
    const g = n.gate.gain;
    if (n.releaseAt === null || t <= n.releaseAt) {
      // Not releasing yet at t, so the gate is exactly 1 there.
      g.cancelScheduledValues(t);
      g.setValueAtTime(1, t);
      g.linearRampToValueAtTime(0, end);
    } else if (n.silentAt !== null && t < n.silentAt && end < n.silentAt) {
      // Mid-release: a ramp spans t, so the hold anchors exactly.
      g.cancelAndHoldAtTime(t);
      g.linearRampToValueAtTime(0, end);
    } else return;
    n.releaseAt = t;
    n.silentAt = end;
    for (const src of n.sources) src.stop(end + STOP_MARGIN);
  }

  function bell(g: Graph, midi: number, t: number, level: number, pan: number) {
    const { ctx } = g;
    const hz = midiToHz(midi);
    const panner = new StereoPannerNode(ctx, { pan });
    panner.connect(g.chimeBus);
    const parts = [
      { ratio: 1, gain: 1, ring: CHIME_RING, detune: 0 },
      { ratio: 2, gain: 0.18, ring: CHIME_RING * 0.5, detune: 4 },
      { ratio: 5.4, gain: 0.05, ring: 0.12, detune: 0 }
    ];
    for (const part of parts) {
      const osc = new OscillatorNode(ctx, { type: 'sine', frequency: hz * part.ratio, detune: part.detune });
      const env = new GainNode(ctx, { gain: 0 });
      osc.connect(env).connect(panner);
      const peak = level * part.gain;
      env.gain.setValueAtTime(0, t);
      env.gain.linearRampToValueAtTime(peak, t + 0.004);
      env.gain.exponentialRampToValueAtTime(peak * 0.001, t + 0.004 + part.ring);
      env.gain.linearRampToValueAtTime(0, t + 0.024 + part.ring);
      osc.start(t);
      osc.stop(t + 0.024 + part.ring + STOP_MARGIN);
      osc.onended = () => {
        osc.disconnect();
        env.disconnect();
        if (part.ratio === 1) panner.disconnect();
      };
    }
  }

  return {
    async resume() {
      const g = ensure();
      if (g && isRealtime(g.ctx) && g.ctx.state !== 'running') await g.ctx.resume();
      await loading;
    },

    play(e) {
      if (e.type === 'off') {
        if (current && current.midi === e.midi && graph) {
          release(current, graph.ctx.currentTime, current.preset.release);
          current = null;
        }
        return;
      }
      if (!enabled) return;
      const g = ensure();
      if (!g) return;
      wake(g);
      const t = g.ctx.currentTime;
      if (current) glide(current, e.midi, t);
      else current = startNote(g, active(), e.midi, 0.55 + 0.45 * (e.velocity / 127), t);
    },

    stop() {
      current = null;
      if (!graph) return;
      const t = graph.ctx.currentTime;
      for (const n of live) release(n, t, STOP_RELEASE);
    },

    setVoice(id) {
      preset = VOICES[id];
      if (!graph) return;
      const t = graph.ctx.currentTime;
      for (const [node, v] of [
        [graph.voiceDry, 1 - preset.wet],
        [graph.voiceWet, preset.wet]
      ] as const) {
        hold(node.gain, t);
        node.gain.setTargetAtTime(v, t, PARAM_TAU);
      }
    },

    setEnabled(on) {
      enabled = on;
      if (!graph) return;
      if (!on && current) {
        release(current, graph.ctx.currentTime, current.preset.release);
        current = null;
      }
      setMaster(graph);
    },

    setVolume(v) {
      volume = Math.max(0, Math.min(1, v));
      if (graph) setMaster(graph);
    },

    chime(kind) {
      if (!enabled) return;
      const g = ensure();
      if (!g) return;
      wake(g);
      const c = CHIMES[kind];
      const t = g.ctx.currentTime + 0.01;
      c.notes.forEach((off, i) => {
        const last = i === c.notes.length - 1;
        const pan = c.notes.length > 1 ? -0.35 + (0.7 * i) / (c.notes.length - 1) : 0;
        bell(g, c.root + off, t + i * c.spacing, CHIME_LEVEL * (last ? 1 : 0.8), pan);
      });
    },

    playAt(midi, whenSec, durSec, gain = 1) {
      if (!enabled) return;
      const g = ensure();
      if (!g) return;
      wake(g);
      const t0 = g.ctx.currentTime + Math.max(0, whenSec);
      const n = startNote(g, active(), midi, Math.max(0, Math.min(1, gain)), t0);
      release(n, t0 + Math.max(n.preset.attack, durSec), n.preset.release);
    }
  };
}
