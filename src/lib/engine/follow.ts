export class StageFollower {
	#pitches: number[];
	#lookahead: number;
	#index = 0;

	constructor(pitches: number[], lookahead = 4) {
		this.#pitches = pitches;
		this.#lookahead = Math.max(1, lookahead);
	}

	get index(): number {
		return this.#index;
	}

	played(midi: number): void {
		const limit = Math.min(this.#pitches.length, this.#index + this.#lookahead);
		for (let i = this.#index; i < limit; i++) {
			if (this.#pitches[i] === midi) {
				this.#index = i + 1;
				return;
			}
		}
	}

	nudge(delta: 1 | -1): void {
		this.#index = Math.max(0, Math.min(this.#pitches.length, this.#index + delta));
	}

	reset(): void {
		this.#index = 0;
	}
}
