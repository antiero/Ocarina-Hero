import { beforeEach, describe, expect, it } from 'vitest';
import { DEFAULT_SETTINGS, loadSettings, saveSettings } from './settings';
import { KEYS } from './store';

describe('settings', () => {
	beforeEach(() => {
		localStorage.clear();
	});

	it('has the expected defaults', () => {
		expect(DEFAULT_SETTINGS).toEqual({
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
		});
	});

	it('merges a stored object missing new keys with defaults', () => {
		localStorage.setItem(KEYS.settings, JSON.stringify({ channel: 3, legato: false, voice: 'warm' }));
		expect(loadSettings()).toEqual({
			...DEFAULT_SETTINGS,
			channel: 3,
			legato: false,
			voice: 'warm'
		});
	});

	it('falls back to defaults on corrupt or invalid stored data', () => {
		localStorage.setItem(KEYS.settings, '{not json');
		expect(loadSettings()).toEqual(DEFAULT_SETTINGS);

		localStorage.setItem(KEYS.settings, JSON.stringify([1, 2, 3]));
		expect(loadSettings()).toEqual(DEFAULT_SETTINGS);
	});

	it('round-trips saved settings', () => {
		const next = {
			...DEFAULT_SETTINGS,
			octave: 1 as const,
			pedal: { kind: 'cc' as const, number: 64, channel: 1 }
		};
		saveSettings(next);
		expect(loadSettings()).toEqual(next);
	});
});
