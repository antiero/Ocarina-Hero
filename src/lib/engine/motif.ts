export type MotifSong = {
	id: string;
	pitches: number[];
	mode: 'once' | 'every';
};

type Entry = MotifSong & {
	armed: boolean;
	armedAtCount: number;
	lastFiredAt: number;
	lastFiredLen: number;
};

const DEBOUNCE_MS = 400;

export class MotifWatcher {
	#entries: Entry[];
	#history: number[] = [];
	#count = 0;

	constructor(songs: MotifSong[]) {
		this.#entries = songs.map((s) => ({
			...s,
			armed: true,
			armedAtCount: 0,
			lastFiredAt: -Infinity,
			lastFiredLen: -Infinity
		}));
	}

	arm(songId?: string): void {
		for (const e of this.#entries) {
			if (songId === undefined || e.id === songId) {
				e.armed = true;
				e.armedAtCount = this.#count;
			}
		}
	}

	played(midi: number, t: number): string[] {
		this.#history.push(midi);
		this.#count++;
		if (this.#history.length > 64) {
			this.#history.shift();
		}

		const fired: string[] = [];
		for (const e of this.#entries) {
			const len = e.pitches.length;
			if (len === 0 || !e.armed) continue;
			if (this.#history.length < len) continue;
			if (this.#count - e.armedAtCount < len) continue;
			if (this.#count - e.lastFiredLen < len) continue;
			if (t - e.lastFiredAt < DEBOUNCE_MS) continue;

			const offset = this.#history.length - len;
			let match = true;
			for (let i = 0; i < len; i++) {
				if (this.#history[offset + i] !== e.pitches[i]) {
					match = false;
					break;
				}
			}
			if (!match) continue;

			e.lastFiredAt = t;
			e.lastFiredLen = this.#count;
			if (e.mode === 'once') e.armed = false;
			fired.push(e.id);
		}
		return fired;
	}
}
