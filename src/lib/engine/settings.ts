import type { FingeringMode } from './fingering';
import { KEYS, load, save } from './store';
import type { VoiceId } from './voice';

export type PedalBinding = { kind: 'note' | 'cc'; number: number; channel: number };

export type Settings = {
	channel: number;
	octave: -1 | 0 | 1 | 2;
	settleMs: number;
	legato: boolean;
	velocity: number;
	tapToPlay: boolean;
	fingering: FingeringMode;
	voice: VoiceId;
	voiceOn: boolean;
	volume: number;
	triggerChannel: number;
	triggerScope: 'current' | 'any';
	pedal: PedalBinding | null;
};

export const DEFAULT_SETTINGS: Settings = {
	channel: 1,
	octave: 0,
	settleMs: 30,
	legato: true,
	velocity: 100,
	tapToPlay: false,
	fingering: 'hori',
	voice: 'sample',
	voiceOn: true,
	volume: 0.8,
	triggerChannel: 16,
	triggerScope: 'current',
	pedal: null
};

const isObj = (x: unknown): x is Record<string, unknown> =>
	typeof x === 'object' && x !== null && !Array.isArray(x);

const isIntIn = (x: unknown, min: number, max: number): x is number =>
	typeof x === 'number' && Number.isInteger(x) && x >= min && x <= max;

const isNumIn = (x: unknown, min: number, max: number): x is number =>
	typeof x === 'number' && Number.isFinite(x) && x >= min && x <= max;

function parsePedal(x: unknown): PedalBinding | null {
	if (x === null) return null;
	if (!isObj(x)) return DEFAULT_SETTINGS.pedal;
	if (x.kind !== 'note' && x.kind !== 'cc') return DEFAULT_SETTINGS.pedal;
	if (!isIntIn(x.number, 0, 127) || !isIntIn(x.channel, 1, 16)) return DEFAULT_SETTINGS.pedal;
	return { kind: x.kind, number: x.number, channel: x.channel };
}

export function loadSettings(): Settings {
	const raw = load<Record<string, unknown>>(KEYS.settings, {}, isObj);
	const voice =
		raw.voice === 'sample' || raw.voice === 'warm' || raw.voice === 'glassy' || raw.voice === 'bass'
			? raw.voice
			: DEFAULT_SETTINGS.voice;
	const octave =
		raw.octave === -1 || raw.octave === 0 || raw.octave === 1 || raw.octave === 2
			? raw.octave
			: DEFAULT_SETTINGS.octave;

	return {
		channel: isIntIn(raw.channel, 1, 16) ? raw.channel : DEFAULT_SETTINGS.channel,
		octave,
		settleMs: isNumIn(raw.settleMs, 0, 80) ? raw.settleMs : DEFAULT_SETTINGS.settleMs,
		legato: typeof raw.legato === 'boolean' ? raw.legato : DEFAULT_SETTINGS.legato,
		velocity: isIntIn(raw.velocity, 1, 127) ? raw.velocity : DEFAULT_SETTINGS.velocity,
		tapToPlay: typeof raw.tapToPlay === 'boolean' ? raw.tapToPlay : DEFAULT_SETTINGS.tapToPlay,
		fingering:
			raw.fingering === 'hori' || raw.fingering === 'piano' || raw.fingering === 'zelda'
				? raw.fingering
				: DEFAULT_SETTINGS.fingering,
		voice,
		voiceOn: typeof raw.voiceOn === 'boolean' ? raw.voiceOn : DEFAULT_SETTINGS.voiceOn,
		volume: isNumIn(raw.volume, 0, 1) ? raw.volume : DEFAULT_SETTINGS.volume,
		triggerChannel: isIntIn(raw.triggerChannel, 1, 16)
			? raw.triggerChannel
			: DEFAULT_SETTINGS.triggerChannel,
		triggerScope:
			raw.triggerScope === 'current' || raw.triggerScope === 'any'
				? raw.triggerScope
				: DEFAULT_SETTINGS.triggerScope,
		pedal: 'pedal' in raw ? parsePedal(raw.pedal) : DEFAULT_SETTINGS.pedal
	};
}

export function saveSettings(s: Settings): void {
	save(KEYS.settings, s);
}
