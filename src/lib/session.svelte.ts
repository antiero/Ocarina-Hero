import { asset } from '$app/paths';
import type { Fingering } from './engine/fingering';
import { createHidSource, type HidStatus } from './engine/hid';
import { createMidiOut, type MidiOut } from './engine/midi';
import { Performer, type NoteEvent } from './engine/performer';
import { loadSettings, saveSettings, type Settings } from './engine/settings';
import { createVoice } from './engine/voice';

export type SongContext = {
	channel: number;
	transpose: number;
	voice: boolean;
} | null;

function createSession() {
	const initial = loadSettings();

	let hidStatus = $state<HidStatus>('disconnected');
	let midiStatus = $state<MidiOut['status']>('off');
	let mask = $state(0);
	let play = $state(false);
	let held = $state<Fingering | null>(null);
	let sounding = $state<{ midi: number; fingering: Fingering } | null>(null);
	let settings = $state<Settings>(initial);
	let showKeys = $state(false);

	let hidMask = 0;
	let hidPlay = false;
	let keyMask = 0;
	let keyPlay = false;
	let touchMask = 0;
	let touchPlay = false;
	let settleTimer: ReturnType<typeof setTimeout> | undefined;

	let songContext: SongContext = null;
	const noteListeners = new Set<(e: NoteEvent) => void>();

	const hid = createHidSource();
	const midi = createMidiOut();
	const voice = createVoice(undefined, asset('samples/ocarina-c4.wav'));

	hidStatus = hid.status;
	midiStatus = midi.status;

	voice.setVoice(initial.voice);
	voice.setEnabled(initial.voiceOn);
	voice.setVolume(initial.volume);

	const performer = new Performer(
		{
			settleMs: initial.settleMs,
			legato: initial.legato,
			velocity: initial.velocity,
			channel: initial.channel,
			transpose: initial.octave * 12,
			tapToPlay: initial.tapToPlay,
			fingering: initial.fingering
		},
		(e) => {
			midi.send(e);
			voice.play(e);
			for (const cb of noteListeners) cb(e);
		}
	);

	function applyOptions() {
		const channel = songContext ? songContext.channel : settings.channel;
		const transpose = settings.octave * 12 + (songContext ? songContext.transpose : 0);
		const voiceEnabled = songContext ? settings.voiceOn && songContext.voice : settings.voiceOn;

		performer.setOptions({
			settleMs: settings.settleMs,
			legato: settings.legato,
			velocity: settings.velocity,
			channel,
			transpose,
			tapToPlay: settings.tapToPlay,
			fingering: settings.fingering
		});
		voice.setVoice(settings.voice);
		voice.setEnabled(voiceEnabled);
		voice.setVolume(settings.volume);

		sounding = performer.sounding
			? { midi: performer.sounding.midi, fingering: performer.sounding.fingering }
			: null;
	}

	hid.onStatus((s) => {
		hidStatus = s;
	});

	midi.onChange(() => {
		midiStatus = midi.status;
	});

	function pushFrame(t: number) {
		clearTimeout(settleTimer);
		settleTimer = undefined;
		const combinedMask = hidMask | keyMask | touchMask;
		const combinedPlay = hidPlay || keyPlay || touchPlay;
		play = combinedPlay;
		performer.frame({ mask: combinedMask, play: combinedPlay, t });
		mask = performer.mask;
		held = performer.held;
		sounding = performer.sounding
			? { midi: performer.sounding.midi, fingering: performer.sounding.fingering }
			: null;

		const hasVirtual = keyMask !== 0 || keyPlay || touchMask !== 0 || touchPlay;
		if (hasVirtual && settings.settleMs > 0) {
			settleTimer = setTimeout(() => pushFrame(performance.now()), settings.settleMs + 2);
		}
	}

	hid.onFrame((f) => {
		hidMask = f.mask;
		hidPlay = f.play;
		pushFrame(f.t);
	});

	return {
		get hid() {
			return hidStatus;
		},
		get midi() {
			return midiStatus;
		},
		get mask() {
			return mask;
		},
		get play() {
			return play;
		},
		get held() {
			return held;
		},
		get sounding() {
			return sounding;
		},
		get settings() {
			return settings;
		},
		get showKeys() {
			return showKeys;
		},
		midiOut: midi,
		voice,
		toggleKeys() {
			showKeys = !showKeys;
		},
		setKeyboardInput(nextMask: number, nextPlay: boolean) {
			keyMask = nextMask;
			keyPlay = nextPlay;
			voice.resume().catch(() => {});
			pushFrame(performance.now());
		},
		setTouchInput(nextMask: number, nextPlay: boolean) {
			touchMask = nextMask;
			touchPlay = nextPlay;
			voice.resume().catch(() => {});
			pushFrame(performance.now());
		},
		update(p: Partial<Settings>) {
			settings = { ...settings, ...p };
			saveSettings(settings);
			applyOptions();
		},
		setSongContext(c: SongContext) {
			songContext = c;
			applyOptions();
		},
		onNote(cb: (e: NoteEvent) => void): () => void {
			noteListeners.add(cb);
			return () => {
				noteListeners.delete(cb);
			};
		},
		async connect() {
			voice.resume().catch(() => {});
			await hid.connect();
		},
		async reconnect() {
			return hid.reconnect();
		},
		async enableMidi() {
			voice.resume().catch(() => {});
			await midi.enable();
			midiStatus = midi.status;
		},
		panic() {
			clearTimeout(settleTimer);
			settleTimer = undefined;
			keyMask = 0;
			keyPlay = false;
			touchMask = 0;
			touchPlay = false;
			play = hidPlay;
			mask = hidMask;
			performer.stop();
			sounding = null;
			midi.panic();
			voice.stop();
		}
	};
}

export const session = createSession();
