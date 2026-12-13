import { describe, expect, it, vi } from 'vitest';
import type { MidiInMessage } from '../engine/midi';
import { REST, type Song } from '../engine/songs';
import { MidiSimulator } from './simulate';

function fakeClock() {
	let now = 0;
	let id = 0;
	const timers = new Map<number, { at: number; fn: () => void }>();
	return {
		now: () => now,
		setTimeout(fn: () => void, ms: number) {
			timers.set(++id, { at: now + ms, fn });
			return id;
		},
		clearTimeout(i: unknown) {
			timers.delete(i as number);
		},
		advance(ms: number) {
			const end = now + ms;
			for (;;) {
				const due = [...timers.entries()].filter(([, t]) => t.at <= end).sort((a, b) => a[1].at - b[1].at);
				if (due.length === 0) break;
				const [key, t] = due[0];
				timers.delete(key);
				now = t.at;
				t.fn();
			}
			now = end;
		}
	};
}

const song: Song = {
	id: 't',
	title: 'Test',
	source: 'mine',
	timeSignature: [4, 4],
	bpm: 120,
	notes: [
		{ midi: 69, beats: 1 },
		{ midi: REST, beats: 1 },
		{ midi: 62, beats: 2 }
	]
};

describe('MidiSimulator', () => {
	it('plays a song as paired note-on / note-off messages in order, then ends', () => {
		const clock = fakeClock();
		const msgs: MidiInMessage[] = [];
		const onEnd = vi.fn();
		const sim = new MidiSimulator((m) => msgs.push(m), { clock });
		sim.play(song, { humanize: false, onEnd });
		expect(sim.playing).toBe(true);
		clock.advance(5000);
		expect(msgs.map((m) => [m.type, 'midi' in m ? m.midi : null])).toEqual([
			['on', 69],
			['off', 69],
			['on', 62],
			['off', 62]
		]);
		// The rest leaves a beat (500 ms at 120 bpm) of silence before the D.
		expect(msgs[2].t - msgs[0].t).toBe(1000);
		expect(onEnd).toHaveBeenCalledOnce();
		expect(sim.playing).toBe(false);
	});

	it('stop releases the sounding note and cancels the rest', () => {
		const clock = fakeClock();
		const msgs: MidiInMessage[] = [];
		const sim = new MidiSimulator((m) => msgs.push(m), { clock });
		sim.play(song, { humanize: false });
		clock.advance(200);
		expect(msgs).toHaveLength(1);
		expect(sim.stop()).toBe(true);
		clock.advance(5000);
		expect(msgs.map((m) => m.type)).toEqual(['on', 'off']);
	});

	it('medley loops through songs and reports each one', () => {
		const clock = fakeClock();
		const seen: string[] = [];
		const sim = new MidiSimulator(() => {}, { clock });
		const other = { ...song, id: 'u', title: 'Other' };
		sim.medley([song, other], { gapMs: 100, onSong: (s) => seen.push(s.id) });
		clock.advance(3 * 2100 + 500);
		expect(seen.slice(0, 3)).toEqual(['t', 'u', 't']);
		sim.stop();
	});
});
