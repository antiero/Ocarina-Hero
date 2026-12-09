import { MAX_WRITTEN, MIN_WRITTEN, REST, type SongNote } from './songs';

export type RecordedEvent = { midi: number; on: number; off: number };

export function quantize(
	events: RecordedEvent[],
	bpm: number,
	grid: 0.25 | 0.5 | 1 = 0.5
): SongNote[] {
	if (events.length === 0 || bpm <= 0) return [];
	const msPerBeat = 60000 / bpm;
	const snap = (beats: number) => Math.max(grid, Math.round(beats / grid) * grid);
	const out: SongNote[] = [];

	for (let i = 0; i < events.length; i++) {
		const ev = events[i];
		if (i > 0) {
			const gapBeats = (ev.on - events[i - 1].off) / msPerBeat;
			if (gapBeats >= grid / 2) {
				out.push({ midi: REST, beats: snap(gapBeats) });
			}
		}
		const durBeats = (ev.off - ev.on) / msPerBeat;
		out.push({ midi: ev.midi, beats: snap(durBeats) });
	}
	return out;
}

const SEMITONES: Record<string, number> = {
	C: 0,
	D: 2,
	E: 4,
	F: 5,
	G: 7,
	A: 9,
	B: 11
};

export function parseNoteText(text: string): SongNote[] | string {
	const tokens = text.trim().split(/\s+/).filter(Boolean);
	if (tokens.length === 0) return 'Enter at least one note';
	const out: SongNote[] = [];

	for (const tok of tokens) {
		const [pitchPart, beatPart] = tok.split(':');
		let beats = 1;
		if (beatPart !== undefined) {
			const b = Number(beatPart);
			if (!Number.isFinite(b) || b <= 0) return `Bad beat in "${tok}"`;
			beats = b;
		}

		if (pitchPart === '-') {
			out.push({ midi: REST, beats });
			continue;
		}

		const m = /^([A-Ga-g])([#b]?)(\d?)$/.exec(pitchPart);
		if (!m) return `Unknown note "${tok}"`;

		const letter = m[1].toUpperCase();
		const acc = m[2] === '#' ? 1 : m[2] === 'b' ? -1 : 0;
		const oct = m[3] ? Number(m[3]) : 4;
		const midi = (oct + 1) * 12 + SEMITONES[letter] + acc;

		if (midi < MIN_WRITTEN || midi > MAX_WRITTEN) {
			return `Out of range "${tok}"`;
		}
		out.push({ midi, beats });
	}
	return out;
}
