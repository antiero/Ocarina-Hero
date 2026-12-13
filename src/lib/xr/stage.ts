import * as THREE from 'three';
import { REST, type Song } from '../engine/songs';
import { noteStyle, STAFF_ROWS, staffRow } from './notestyle';
import type { Particles } from './particles';
import { cardTexture, glowTexture, glyphTexture, PALETTE, setText, textMesh } from './textures';

const W = 1.0;
const ROW = 0.05;
const TOP = 0.1;
const CARD_W = 1.28;
const CARD_H = 0.5;
const TITLE_H = 0.066;

const FLASH = 0.4;
const REPLAY_MAX = 2.6;
const DISSOLVE = 1.5;
const TITLE_IN = 0.5;
const TITLE_HOLD = 1.7;
const TITLE_OUT = 0.9;
const RESTORE = 0.7;

type Slot = {
	midi: number;
	glyph: THREE.Mesh;
	halo: THREE.Mesh;
	color: THREE.Color;
	base: THREE.Vector3;
	filled: boolean;
	pop: number;
	replayAt: number;
};

type Miss = { mesh: THREE.Mesh; age: number };

type Celebration = {
	t: number;
	replay: number;
	dissolveAt: number;
	titleAt: number;
	end: number;
	lit: Set<number>;
	dissolved: Set<number>;
	ring: THREE.Mesh;
	title: THREE.Mesh;
	done: () => void;
};

const ease = (t: number) => 1 - Math.pow(1 - t, 3);
const clamp01 = (t: number) => Math.max(0, Math.min(1, t));
const rowY = (midi: number) => TOP - staffRow(midi) * ROW;

/**
 * Stage: a floating golden staff that shows the song to play. Notes fill in
 * as they are played; a wrong note slips off the staff. When the song is
 * complete, the staff flashes, the notes light up again in the song's
 * rhythm, then dissolve upward into light while the title appears.
 */
export class StageViz {
	readonly group = new THREE.Group();
	#particles: Particles;
	#card: THREE.Mesh;
	#lines: THREE.Mesh[] = [];
	#title: THREE.Mesh;
	#cursor: THREE.Mesh;
	#slots: Slot[] = [];
	#misses: Miss[] = [];
	#next = 0;
	#time = 0;
	#cel: Celebration | null = null;
	#restoreT = 1;
	#song: Song | null = null;

	constructor(particles: Particles) {
		this.#particles = particles;
		this.group.position.set(0, 0.02, 0);

		this.#card = new THREE.Mesh(
			new THREE.PlaneGeometry(CARD_W, CARD_H),
			new THREE.MeshBasicMaterial({
				map: cardTexture(1280, 500),
				transparent: true,
				opacity: 0.92,
				depthWrite: false
			})
		);
		this.#card.position.set(0, 0.035, -0.012);
		this.#card.renderOrder = 1;
		this.group.add(this.#card);

		const lineGeo = new THREE.BoxGeometry(W + 0.06, 0.0028, 0.002);
		STAFF_ROWS.forEach((midi) => {
			const line = new THREE.Mesh(
				lineGeo,
				new THREE.MeshBasicMaterial({
					color: PALETTE.gold,
					transparent: true,
					opacity: 0.55,
					depthWrite: false
				})
			);
			line.position.set(0, rowY(midi), 0);
			line.renderOrder = 2;
			this.#lines.push(line);
			this.group.add(line);
		});

		this.#title = textMesh(' ', TITLE_H);
		this.#title.position.set(0, 0.205, 0);
		this.#title.renderOrder = 3;
		this.group.add(this.#title);


		this.#cursor = new THREE.Mesh(
			new THREE.RingGeometry(0.036, 0.042, 48),
			new THREE.MeshBasicMaterial({
				color: '#fff3c4',
				transparent: true,
				opacity: 0.8,
				blending: THREE.AdditiveBlending,
				depthWrite: false
			})
		);
		this.#cursor.renderOrder = 6;
		this.group.add(this.#cursor);
	}

	get celebrating() {
		return this.#cel !== null;
	}

	/** Lay out a song's notes on the staff as dim targets. */
	setSong(song: Song) {
		this.#song = song;
		this.#endCelebration(false);
		for (const s of this.#slots) this.#disposeSlot(s);
		this.#slots = [];
		const notes = song.notes.filter((n) => n.midi !== REST);
		const n = notes.length;
		const size = Math.min(0.068, (W / Math.max(1, n)) * 0.82);
		const secPerBeat = 60 / song.bpm;

		let beat = 0;
		const starts: number[] = [];
		for (const note of song.notes) {
			if (note.midi !== REST) starts.push(beat * secPerBeat);
			beat += note.beats;
		}
		const total = starts.length > 0 ? starts[starts.length - 1] : 0;
		const scale = total > 0 ? Math.min(1, REPLAY_MAX / total) : 1;

		notes.forEach((note, i) => {
			const style = noteStyle(note.midi);
			const color = new THREE.Color(style.color);
			const base = new THREE.Vector3(-W / 2 + (W * (i + 0.5)) / n, rowY(note.midi), 0.004);
			const glyph = new THREE.Mesh(
				new THREE.PlaneGeometry(size, size),
				new THREE.MeshBasicMaterial({
					map: glyphTexture(style.label, style.color),
					transparent: true,
					opacity: 0.34,
					depthWrite: false,
					toneMapped: false
				})
			);
			glyph.position.copy(base);
			glyph.renderOrder = 5;
			const halo = new THREE.Mesh(
				new THREE.PlaneGeometry(size * 3.2, size * 3.2),
				new THREE.MeshBasicMaterial({
					map: glowTexture(),
					color,
					transparent: true,
					opacity: 0,
					blending: THREE.AdditiveBlending,
					depthWrite: false
				})
			);
			halo.position.copy(base);
			halo.renderOrder = 4;
			this.group.add(halo, glyph);
			this.#slots.push({
				midi: note.midi,
				glyph,
				halo,
				color,
				base,
				filled: false,
				pop: 0,
				replayAt: starts[i] * scale
			});
		});
		this.#cursor.scale.setScalar(size / 0.068);
		this.#next = 0;
		setText(this.#title, song.title, TITLE_H);
		this.#restoreT = 0;
	}

	/** Mark notes before `index` as played; the newest gets a pop and burst. */
	progress(index: number) {
		if (this.#cel) return;
		for (let i = 0; i < this.#slots.length; i++) {
			const s = this.#slots[i];
			const fill = i < index;
			if (fill && !s.filled) {
				s.pop = 1;
				this.#burstAt(s, 30, 0.35);
			}
			s.filled = fill;
		}
		this.#next = index;
	}

	/** A note that wasn't the next one: show it slipping off the staff. */
	miss(midi: number) {
		if (this.#cel) return;
		const style = noteStyle(midi);
		const x = this.#slots[Math.min(this.#next, this.#slots.length - 1)]?.base.x ?? 0;
		const mesh = new THREE.Mesh(
			new THREE.PlaneGeometry(0.05, 0.05),
			new THREE.MeshBasicMaterial({
				map: glyphTexture(style.label, style.color),
				transparent: true,
				opacity: 0.7,
				depthWrite: false
			})
		);
		mesh.position.set(x, rowY(midi), 0.02);
		mesh.renderOrder = 6;
		this.group.add(mesh);
		this.#misses.push({ mesh, age: 0 });
	}

	/** Play the "song complete" sequence, then call `done`. */
	celebrate(done: () => void) {
		if (this.#cel || !this.#song) return;
		for (const s of this.#slots) s.filled = true;
		const last = this.#slots.length > 0 ? this.#slots[this.#slots.length - 1].replayAt : 0;
		const replay = last + 0.45;
		const dissolveAt = FLASH + replay + 0.15;
		// The title rises once most notes have broken into light.
		const titleAt = dissolveAt + 0.45 + this.#slots.length * 0.07;
		const end = titleAt + TITLE_IN + TITLE_HOLD + TITLE_OUT;

		const ring = new THREE.Mesh(
			new THREE.RingGeometry(0.96, 1, 96),
			new THREE.MeshBasicMaterial({
				color: PALETTE.goldBright,
				transparent: true,
				opacity: 0,
				blending: THREE.AdditiveBlending,
				depthWrite: false
			})
		);
		ring.position.set(0, 0.03, 0.03);
		ring.renderOrder = 8;
		const title = textMesh(this.#song.title, 0.11);
		title.position.set(0, 0.03, 0.05);
		title.renderOrder = 9;
		(title.material as THREE.MeshBasicMaterial).opacity = 0;
		this.group.add(ring, title);

		this.#cel = {
			t: 0,
			replay,
			dissolveAt,
			titleAt,
			end,
			lit: new Set(),
			dissolved: new Set(),
			ring,
			title,
			done
		};
	}

	#endCelebration(callDone: boolean) {
		const c = this.#cel;
		if (!c) return;
		this.group.remove(c.ring, c.title);
		c.ring.geometry.dispose();
		(c.ring.material as THREE.Material).dispose();
		c.title.geometry.dispose();
		(c.title.material as THREE.MeshBasicMaterial).map?.dispose();
		(c.title.material as THREE.Material).dispose();
		this.#cel = null;
		if (callDone) c.done();
	}

	#world(v: THREE.Vector3) {
		return v.clone().applyMatrix4(this.group.matrixWorld);
	}

	#burstAt(s: Slot, count: number, speed: number) {
		this.group.updateMatrixWorld();
		this.#particles.burst(this.#world(s.glyph.position), s.color, count, speed, 0.016, 1.2);
	}

	#disposeSlot(s: Slot) {
		this.group.remove(s.glyph, s.halo);
		s.glyph.geometry.dispose();
		(s.glyph.material as THREE.Material).dispose();
		s.halo.geometry.dispose();
		(s.halo.material as THREE.Material).dispose();
	}

	update(dt: number) {
		this.#time += dt;
		this.group.updateMatrixWorld();
		const c = this.#cel;
		if (c) c.t += dt;
		const restoring = !c && this.#restoreT < 1;
		if (restoring) this.#restoreT = Math.min(1, this.#restoreT + dt / RESTORE);
		const appear = ease(this.#restoreT);

		// Staff lines: brighten on the flash, ripple out on dissolve, return after.
		let lineGlow = 0;
		let lineFade = 1;
		if (c) {
			lineGlow = c.t < FLASH ? Math.sin((c.t / FLASH) * Math.PI) : 0;
			if (c.t > c.dissolveAt) lineFade = 1 - clamp01((c.t - c.dissolveAt) / DISSOLVE);
			if (c.t > c.end - RESTORE) lineFade = Math.max(lineFade, clamp01((c.t - (c.end - RESTORE)) / RESTORE));
		}
		this.#lines.forEach((line, r) => {
			const m = line.material as THREE.MeshBasicMaterial;
			const rowHit = c ? this.#rowFlash(c, STAFF_ROWS[r]) : 0;
			m.opacity = (0.55 + lineGlow * 0.45 + rowHit * 0.45) * lineFade * appear;
			m.color.set(PALETTE.gold).lerp(new THREE.Color('#ffffff'), Math.max(lineGlow, rowHit) * 0.7);
			line.scale.x = c && c.t > c.dissolveAt ? Math.max(0.001, lineFade) : 1;
		});
		const cm = this.#card.material as THREE.MeshBasicMaterial;
		cm.opacity = 0.92 * appear * (c ? 0.55 + 0.45 * lineFade : 1);
		const tm = this.#title.material as THREE.MeshBasicMaterial;
		tm.opacity = appear * (c ? Math.max(0, 1 - c.t / FLASH) : 1);

		// Next-note cursor.
		const target = this.#slots[this.#next];
		const cur = this.#cursor.material as THREE.MeshBasicMaterial;
		if (target && !c) {
			this.#cursor.visible = true;
			this.#cursor.position.set(target.base.x, target.base.y, 0.006);
			cur.opacity = (0.45 + 0.4 * Math.sin(this.#time * 5)) * appear;
			this.#cursor.rotation.z += dt * 0.8;
		} else {
			this.#cursor.visible = false;
		}

		for (let i = 0; i < this.#slots.length; i++) this.#updateSlot(this.#slots[i], i, dt, appear, c);

		for (const m of [...this.#misses]) {
			m.age += dt;
			const t = m.age / 0.8;
			m.mesh.position.y -= dt * 0.08;
			m.mesh.rotation.z += dt * 1.5;
			(m.mesh.material as THREE.MeshBasicMaterial).opacity = 0.7 * (1 - t);
			if (t >= 1) {
				this.group.remove(m.mesh);
				m.mesh.geometry.dispose();
				(m.mesh.material as THREE.Material).dispose();
				this.#misses = this.#misses.filter((x) => x !== m);
			}
		}

		if (c) this.#updateCelebration(c);
	}

	#rowFlash(c: Celebration, midi: number): number {
		const rt = c.t - FLASH;
		let v = 0;
		for (const s of this.#slots) {
			if (s.midi !== midi) continue;
			const dt = rt - s.replayAt;
			if (dt >= 0 && dt < 0.5) v = Math.max(v, 1 - dt / 0.5);
		}
		return c.t < c.dissolveAt ? v : 0;
	}

	#updateSlot(s: Slot, i: number, dt: number, appear: number, c: Celebration | null) {
		const gm = s.glyph.material as THREE.MeshBasicMaterial;
		const hm = s.halo.material as THREE.MeshBasicMaterial;
		s.pop = Math.max(0, s.pop - dt * 3);
		let scale = 1 + ease(s.pop) * 0.45;
		let opacity = (s.filled ? 1 : 0.34) * appear;
		let halo = s.filled ? 0.35 + s.pop * 0.6 : 0;
		s.glyph.position.copy(s.base);

		if (c) {
			const rt = c.t - FLASH;
			if (c.t < FLASH) {
				// 1. Flash: every note swells together.
				const f = Math.sin((c.t / FLASH) * Math.PI);
				scale = 1 + f * 0.3;
				halo = 0.4 + f * 0.6;
			} else if (c.t < c.dissolveAt) {
				// 2. Replay: notes light up again in the song's rhythm.
				const since = rt - s.replayAt;
				if (since >= 0 && !c.lit.has(i)) {
					c.lit.add(i);
					this.#burstAt(s, 22, 0.25);
					const w = this.#world(s.glyph.position);
					for (let k = 0; k < 14; k++) {
						this.#particles.emit({
							pos: w.clone().add(new THREE.Vector3((Math.random() - 0.5) * 0.03, 0, 0)),
							vel: new THREE.Vector3(0, 0.25 + Math.random() * 0.25, 0),
							color: s.color,
							size: 0.014,
							life: 1.1,
							drag: 1.2
						});
					}
				}
				const k = since >= 0 && since < 0.45 ? 1 - since / 0.45 : 0;
				scale = 1 + ease(k) * 0.55;
				halo = 0.35 + k * 0.9;
			} else {
				// 3. Dissolve: left to right, each note breaks into rising light.
				const start = c.dissolveAt + i * 0.07;
				const k = clamp01((c.t - start) / 0.6);
				if (k > 0 && !c.dissolved.has(i)) {
					c.dissolved.add(i);
					const w = this.#world(s.glyph.position);
					for (let n = 0; n < 40; n++) {
						const a = Math.random() * Math.PI * 2;
						this.#particles.emit({
							pos: w.clone().add(new THREE.Vector3(Math.cos(a) * 0.02, (Math.random() - 0.5) * 0.03, Math.sin(a) * 0.02)),
							vel: new THREE.Vector3(Math.cos(a) * 0.05, 0.12 + Math.random() * 0.22, Math.sin(a) * 0.05),
							color: Math.random() < 0.3 ? new THREE.Color(PALETTE.goldBright) : s.color,
							size: 0.008 + Math.random() * 0.012,
							life: 1.8 + Math.random() * 1.4,
							drag: 0.4,
							lift: 0.04,
							swirl: 2.2
						});
					}
				}
				s.glyph.position.y = s.base.y + ease(k) * 0.06;
				scale = 1 + k * 0.2;
				opacity = 1 - ease(k);
				halo = (1 - k) * 0.8;
				// 4. Restore: dim targets fade back in for the next go.
				const back = clamp01((c.t - (c.end - RESTORE)) / RESTORE);
				if (back > 0) {
					s.glyph.position.copy(s.base);
					scale = 1;
					opacity = 0.34 * back;
					halo = 0;
				}
			}
		}

		s.glyph.scale.setScalar(scale);
		gm.opacity = opacity;
		s.halo.position.copy(s.glyph.position);
		s.halo.scale.setScalar(scale);
		hm.opacity = halo * appear;
	}

	#updateCelebration(c: Celebration) {
		const rm = c.ring.material as THREE.MeshBasicMaterial;
		const tm = c.title.material as THREE.MeshBasicMaterial;
		const tt = c.t - c.titleAt;
		if (tt >= 0) {
			const inK = clamp01(tt / TITLE_IN);
			const outK = clamp01((tt - TITLE_IN - TITLE_HOLD) / TITLE_OUT);
			tm.opacity = ease(inK) * (1 - outK);
			c.title.scale.setScalar(0.88 + 0.12 * ease(inK) + outK * 0.06);
			c.title.position.y = 0.03 + outK * 0.04;
			const rk = clamp01(tt / 1.6);
			c.ring.scale.setScalar(0.06 + ease(rk) * 0.55);
			rm.opacity = 0.9 * (1 - rk);
			if (tt < 0.05 && !c.ring.userData.burst) {
				c.ring.userData.burst = true;
				const w = this.#world(c.title.position);
				this.#particles.burst(w, new THREE.Color(PALETTE.goldBright), 90, 0.6, 0.016, 2);
			}
		}
		if (c.t >= c.end) {
			for (const s of this.#slots) s.filled = false;
			this.#next = 0;
			this.#restoreT = 1;
			this.#endCelebration(true);
		}
	}

	clear() {
		this.#endCelebration(false);
		for (const s of this.#slots) {
			s.filled = false;
			s.pop = 0;
		}
		this.#next = 0;
	}
}
