import * as THREE from 'three';
import { noteStyle, pitchSpread } from './notestyle';
import type { Particles } from './particles';
import { glowTexture, glyphTexture, PALETTE } from './textures';

/** Distance from the listener to the arc the notes settle on, metres. */
const ARC_R = 1.1;
const GLYPH = 0.085;
const FLIGHT = 0.5;
const FADE = 3.4;
const MAX_NOTES = 28;

type Note = {
	glyph: THREE.Mesh;
	halo: THREE.Mesh;
	from: THREE.Vector3;
	ctrl: THREE.Vector3;
	to: THREE.Vector3;
	color: THREE.Color;
	outMidi: number;
	age: number;
	held: boolean;
	releasedAt: number | null;
	landed: boolean;
	seed: number;
};

type Ribbon = { mesh: THREE.Mesh; age: number; total: number };
type Wave = { mesh: THREE.Mesh; age: number };

const tmp = new THREE.Vector3();
const ease = (t: number) => 1 - Math.pow(1 - t, 3);

/**
 * Free Play: every note rises from a golden ring as a glowing glyph, arcs out
 * to a place set by its pitch (low notes left, high notes right and higher),
 * and hangs there while held. Consecutive notes are joined by a fading
 * ribbon, so a melody leaves its shape in the room.
 */
export class FreePlayViz {
	readonly group = new THREE.Group();
	#particles: Particles;
	#altar = new THREE.Group();
	#ring: THREE.Mesh;
	#runes: THREE.Group;
	#altarGlow: THREE.Mesh;
	#pulse = 0;
	#notes: Note[] = [];
	#ribbons: Ribbon[] = [];
	#waves: Wave[] = [];
	#last: { pos: THREE.Vector3; color: THREE.Color; at: number } | null = null;
	#time = 0;
	#ambientAcc = 0;
	#gold = new THREE.Color(PALETTE.goldBright);
	#listener = new THREE.Vector3(0, 0.12, ARC_R);

	constructor(particles: Particles) {
		this.#particles = particles;

		this.#altar.position.set(0, -0.2, 0);
		const ringMat = new THREE.MeshBasicMaterial({
			color: PALETTE.goldBright,
			transparent: true,
			opacity: 0.75,
			blending: THREE.AdditiveBlending,
			depthWrite: false,
			side: THREE.DoubleSide
		});
		this.#ring = new THREE.Mesh(new THREE.RingGeometry(0.15, 0.156, 96), ringMat);
		this.#ring.rotation.x = -Math.PI / 2;
		this.#altar.add(this.#ring);

		const inner = new THREE.Mesh(new THREE.RingGeometry(0.105, 0.108, 96), ringMat.clone());
		(inner.material as THREE.MeshBasicMaterial).opacity = 0.4;
		inner.rotation.x = -Math.PI / 2;
		this.#altar.add(inner);

		this.#runes = new THREE.Group();
		const diamond = new THREE.PlaneGeometry(0.012, 0.012);
		for (let i = 0; i < 16; i++) {
			const d = new THREE.Mesh(diamond, ringMat);
			const a = (i / 16) * Math.PI * 2;
			d.position.set(Math.cos(a) * 0.18, 0, Math.sin(a) * 0.18);
			d.rotation.set(-Math.PI / 2, 0, Math.PI / 4);
			this.#runes.add(d);
		}
		this.#altar.add(this.#runes);

		this.#altarGlow = new THREE.Mesh(
			new THREE.PlaneGeometry(0.55, 0.55),
			new THREE.MeshBasicMaterial({
				map: glowTexture(),
				color: PALETTE.gold,
				transparent: true,
				opacity: 0.3,
				blending: THREE.AdditiveBlending,
				depthWrite: false
			})
		);
		this.#altarGlow.rotation.x = -Math.PI / 2;
		this.#altar.add(this.#altarGlow);
		this.group.add(this.#altar);
	}

	noteOn(midi: number, outMidi: number, velocity = 100) {
		const style = noteStyle(midi);
		const color = new THREE.Color(style.color);
		const spread = pitchSpread(midi);
		const theta = THREE.MathUtils.degToRad(-55 + spread * 110 + (Math.random() - 0.5) * 8);
		const to = new THREE.Vector3(
			Math.sin(theta) * ARC_R,
			-0.02 + spread * 0.42 + (Math.random() - 0.5) * 0.05,
			ARC_R - Math.cos(theta) * ARC_R
		);
		const from = this.#altar.position.clone();
		const ctrl = from.clone().lerp(to, 0.5);
		ctrl.y = Math.max(from.y, to.y) + 0.22;

		const glyph = new THREE.Mesh(
			new THREE.PlaneGeometry(GLYPH, GLYPH),
			new THREE.MeshBasicMaterial({
				map: glyphTexture(style.label, style.color),
				transparent: true,
				depthWrite: false,
				toneMapped: false
			})
		);
		glyph.renderOrder = 5;
		const halo = new THREE.Mesh(
			new THREE.PlaneGeometry(GLYPH * 3.6, GLYPH * 3.6),
			new THREE.MeshBasicMaterial({
				map: glowTexture(),
				color,
				transparent: true,
				opacity: 0.5 + (velocity / 127) * 0.4,
				blending: THREE.AdditiveBlending,
				depthWrite: false
			})
		);
		halo.renderOrder = 4;
		glyph.position.copy(from);
		halo.position.copy(from);
		glyph.scale.setScalar(0.2);
		this.group.add(halo, glyph);

		// A held note that is re-struck (legato) releases the earlier copy.
		this.noteOff(outMidi);
		this.#notes.push({
			glyph,
			halo,
			from,
			ctrl,
			to,
			color,
			outMidi,
			age: 0,
			held: true,
			releasedAt: null,
			landed: false,
			seed: Math.random() * 100
		});
		while (this.#notes.length > MAX_NOTES) this.#remove(this.#notes[0]);

		if (this.#last && this.#time - this.#last.at < 3) this.#ribbon(this.#last.pos, to, this.#last.color, color);
		this.#last = { pos: to, color, at: this.#time };

		this.#pulse = 1;
		this.#particles.burst(
			tmp.copy(this.#altar.position).add(new THREE.Vector3(0, 0.02, 0)).applyMatrix4(this.group.matrixWorld),
			color,
			26,
			0.32,
			0.016,
			1.1
		);
	}

	noteOff(outMidi: number) {
		for (const n of this.#notes) {
			if (n.held && n.outMidi === outMidi) {
				n.held = false;
				n.releasedAt = n.age;
			}
		}
	}

	allOff() {
		for (const n of this.#notes) {
			if (n.held) {
				n.held = false;
				n.releasedAt = n.age;
			}
		}
	}

	#ribbon(a: THREE.Vector3, b: THREE.Vector3, ca: THREE.Color, cb: THREE.Color) {
		const mid = a.clone().lerp(b, 0.5);
		mid.y += 0.12 + a.distanceTo(b) * 0.25;
		const curve = new THREE.QuadraticBezierCurve3(a.clone(), mid, b.clone());
		const geo = new THREE.TubeGeometry(curve, 48, 0.0028, 5, false);
		const colors: number[] = [];
		const pos = geo.getAttribute('position');
		const segs = 48;
		const ring = 6;
		for (let i = 0; i < pos.count; i++) {
			const t = Math.floor(i / ring) / segs;
			const c = ca.clone().lerp(cb, t);
			colors.push(c.r, c.g, c.b);
		}
		geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
		const mesh = new THREE.Mesh(
			geo,
			new THREE.MeshBasicMaterial({
				vertexColors: true,
				transparent: true,
				opacity: 0.9,
				blending: THREE.AdditiveBlending,
				depthWrite: false
			})
		);
		geo.setDrawRange(0, 0);
		this.group.add(mesh);
		this.#ribbons.push({ mesh, age: 0, total: geo.index?.count ?? 0 });
	}

	#wave(at: THREE.Vector3, color: THREE.Color) {
		const mesh = new THREE.Mesh(
			new THREE.RingGeometry(0.9, 1, 64),
			new THREE.MeshBasicMaterial({
				color,
				transparent: true,
				opacity: 0.8,
				blending: THREE.AdditiveBlending,
				depthWrite: false,
				side: THREE.DoubleSide
			})
		);
		mesh.position.copy(at);
		mesh.lookAt(tmp.copy(this.#listener).applyMatrix4(this.group.matrixWorld));
		mesh.scale.setScalar(0.04);
		this.group.add(mesh);
		this.#waves.push({ mesh, age: 0 });
	}

	#remove(n: Note) {
		this.group.remove(n.glyph, n.halo);
		n.glyph.geometry.dispose();
		(n.glyph.material as THREE.Material).dispose();
		n.halo.geometry.dispose();
		(n.halo.material as THREE.Material).dispose();
		this.#notes = this.#notes.filter((x) => x !== n);
	}

	update(dt: number) {
		this.#time += dt;
		const p = this.#particles;
		this.group.updateMatrixWorld();
		const listenerWorld = tmp.copy(this.#listener).applyMatrix4(this.group.matrixWorld).clone();

		// Altar breathes and spins; each note makes it flare.
		this.#pulse = Math.max(0, this.#pulse - dt * 2.2);
		this.#runes.rotation.y += dt * 0.25;
		this.#ring.rotation.z -= dt * 0.1;
		const s = 1 + this.#pulse * 0.18 + Math.sin(this.#time * 1.3) * 0.015;
		this.#ring.scale.setScalar(s);
		(this.#altarGlow.material as THREE.MeshBasicMaterial).opacity = 0.22 + this.#pulse * 0.5;

		// Ambient motes keep the space gently alive between notes.
		this.#ambientAcc += dt * 9;
		while (this.#ambientAcc >= 1) {
			this.#ambientAcc -= 1;
			p.emit({
				pos: new THREE.Vector3(
					(Math.random() - 0.5) * 1.8,
					-0.35 + Math.random() * 0.9,
					(Math.random() - 0.5) * 0.9
				).applyMatrix4(this.group.matrixWorld),
				vel: new THREE.Vector3((Math.random() - 0.5) * 0.02, 0.01, (Math.random() - 0.5) * 0.02),
				color: this.#gold,
				size: 0.006 + Math.random() * 0.006,
				life: 5 + Math.random() * 3,
				drag: 0,
				lift: 0.002
			});
		}
		// A thin fountain of gold rises from the altar.
		if (Math.random() < dt * 14) {
			const a = Math.random() * Math.PI * 2;
			p.emit({
				pos: new THREE.Vector3(Math.cos(a) * 0.15, 0, Math.sin(a) * 0.15)
					.add(this.#altar.position)
					.applyMatrix4(this.group.matrixWorld),
				vel: new THREE.Vector3(0, 0.05 + Math.random() * 0.04, 0),
				color: this.#gold,
				size: 0.008,
				life: 1.8,
				drag: 0,
				swirl: 0.8
			});
		}

		for (const n of [...this.#notes]) {
			n.age += dt;
			const gm = n.glyph.material as THREE.MeshBasicMaterial;
			const hm = n.halo.material as THREE.MeshBasicMaterial;
			const world = new THREE.Vector3();
			if (n.age < FLIGHT) {
				const t = ease(n.age / FLIGHT);
				const a = n.from.clone().lerp(n.ctrl, t);
				const b = n.ctrl.clone().lerp(n.to, t);
				n.glyph.position.copy(a.lerp(b, t));
				n.glyph.scale.setScalar(0.25 + 0.75 * t);
				world.copy(n.glyph.position).applyMatrix4(this.group.matrixWorld);
				p.emit({ pos: world, color: n.color, size: 0.02, life: 0.7, drag: 2 });
			} else {
				if (!n.landed) {
					n.landed = true;
					n.glyph.position.copy(n.to);
					world.copy(n.to).applyMatrix4(this.group.matrixWorld);
					p.burst(world, n.color, 36, 0.45, 0.02, 1.4);
					this.#wave(n.to, n.color);
				}
				const bob = Math.sin(this.#time * 2 + n.seed) * 0.006;
				if (n.held) {
					n.glyph.position.y = n.to.y + bob;
					n.glyph.scale.setScalar(1 + Math.sin(this.#time * 6 + n.seed) * 0.05);
					if (Math.random() < dt * 40) {
						world.copy(n.glyph.position).applyMatrix4(this.group.matrixWorld);
						p.emit({
							pos: world.add(new THREE.Vector3().randomDirection().multiplyScalar(0.03)),
							vel: new THREE.Vector3(0, 0.06, 0),
							color: n.color,
							size: 0.012,
							life: 1.6,
							drag: 0.2,
							swirl: 1.5
						});
					}
				} else {
					const since = n.age - (n.releasedAt ?? n.age);
					const k = Math.min(1, since / FADE);
					n.glyph.position.y += dt * 0.05;
					n.glyph.scale.setScalar(1 - k * 0.35);
					gm.opacity = 1 - k * k;
					hm.opacity = (1 - k) * 0.6;
					if (k >= 1) {
						world.copy(n.glyph.position).applyMatrix4(this.group.matrixWorld);
						p.burst(world, n.color, 14, 0.12, 0.012, 1.2);
						this.#remove(n);
						continue;
					}
				}
			}
			n.halo.position.copy(n.glyph.position);
			n.halo.scale.setScalar(n.glyph.scale.x * (1 + Math.sin(this.#time * 4 + n.seed) * 0.08));
			n.glyph.lookAt(listenerWorld);
			n.halo.quaternion.copy(n.glyph.quaternion);
		}

		for (const r of [...this.#ribbons]) {
			r.age += dt;
			const draw = Math.min(1, r.age / 0.35);
			const step = 6 * 5;
			r.mesh.geometry.setDrawRange(0, Math.floor((r.total * draw) / step) * step);
			const m = r.mesh.material as THREE.MeshBasicMaterial;
			m.opacity = 0.9 * Math.max(0, 1 - Math.max(0, r.age - 1.2) / 3.5);
			if (r.age > 4.7) {
				this.group.remove(r.mesh);
				r.mesh.geometry.dispose();
				m.dispose();
				this.#ribbons = this.#ribbons.filter((x) => x !== r);
			}
		}

		for (const w of [...this.#waves]) {
			w.age += dt;
			const t = w.age / 0.9;
			w.mesh.scale.setScalar(0.04 + ease(Math.min(1, t)) * 0.22);
			(w.mesh.material as THREE.MeshBasicMaterial).opacity = 0.8 * (1 - t);
			if (t >= 1) {
				this.group.remove(w.mesh);
				w.mesh.geometry.dispose();
				(w.mesh.material as THREE.Material).dispose();
				this.#waves = this.#waves.filter((x) => x !== w);
			}
		}
	}

	clear() {
		for (const n of [...this.#notes]) this.#remove(n);
		for (const r of this.#ribbons) this.group.remove(r.mesh);
		for (const w of this.#waves) this.group.remove(w.mesh);
		this.#ribbons = [];
		this.#waves = [];
		this.#last = null;
	}
}
