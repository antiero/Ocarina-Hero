import * as THREE from 'three';

export type Emit = {
	pos: THREE.Vector3;
	vel?: THREE.Vector3;
	color: THREE.Color;
	size?: number;
	life?: number;
	/** Upward (+) or downward (-) acceleration, m/s². */
	lift?: number;
	/** Velocity damping per second, 0..1. */
	drag?: number;
	/** Sideways swirl around the vertical axis, rad/s. */
	swirl?: number;
};

const VERT = /* glsl */ `
attribute vec3 iPos;
attribute vec4 iColor;
attribute float iSize;
varying vec2 vUv;
varying vec4 vColor;
void main() {
	vUv = uv;
	vColor = iColor;
	vec4 mv = modelViewMatrix * vec4(iPos, 1.0);
	mv.xy += position.xy * iSize;
	gl_Position = projectionMatrix * mv;
}
`;

const FRAG = /* glsl */ `
varying vec2 vUv;
varying vec4 vColor;
void main() {
	float d = length(vUv - 0.5) * 2.0;
	float core = exp(-d * d * 18.0);
	float halo = exp(-d * d * 4.0) * 0.45;
	float a = (core + halo) * vColor.a;
	if (a < 0.003) discard;
	gl_FragColor = vec4(mix(vColor.rgb, vec3(1.0), core * 0.6) * a, a);
}
`;

/**
 * A pooled set of glowing motes drawn as camera-facing quads in one draw call.
 * Quads are billboarded in view space, so they work in stereo XR as well as
 * the flat preview.
 */
export class Particles {
	readonly mesh: THREE.Mesh;
	#n: number;
	#pos: Float32Array;
	#col: Float32Array;
	#size: Float32Array;
	#vel: Float32Array;
	#base: Float32Array;
	#life: Float32Array;
	#age: Float32Array;
	#lift: Float32Array;
	#drag: Float32Array;
	#swirl: Float32Array;
	#next = 0;
	#aPos: THREE.InstancedBufferAttribute;
	#aCol: THREE.InstancedBufferAttribute;
	#aSize: THREE.InstancedBufferAttribute;

	constructor(capacity = 2400) {
		this.#n = capacity;
		this.#pos = new Float32Array(capacity * 3);
		this.#col = new Float32Array(capacity * 4);
		this.#size = new Float32Array(capacity);
		this.#vel = new Float32Array(capacity * 3);
		this.#base = new Float32Array(capacity);
		this.#life = new Float32Array(capacity);
		this.#age = new Float32Array(capacity).fill(Infinity);
		this.#lift = new Float32Array(capacity);
		this.#drag = new Float32Array(capacity);
		this.#swirl = new Float32Array(capacity);

		const geo = new THREE.InstancedBufferGeometry();
		const quad = new THREE.PlaneGeometry(1, 1);
		geo.index = quad.index;
		geo.setAttribute('position', quad.getAttribute('position'));
		geo.setAttribute('uv', quad.getAttribute('uv'));
		this.#aPos = new THREE.InstancedBufferAttribute(this.#pos, 3).setUsage(THREE.DynamicDrawUsage);
		this.#aCol = new THREE.InstancedBufferAttribute(this.#col, 4).setUsage(THREE.DynamicDrawUsage);
		this.#aSize = new THREE.InstancedBufferAttribute(this.#size, 1).setUsage(THREE.DynamicDrawUsage);
		geo.setAttribute('iPos', this.#aPos);
		geo.setAttribute('iColor', this.#aCol);
		geo.setAttribute('iSize', this.#aSize);
		geo.instanceCount = capacity;

		const mat = new THREE.ShaderMaterial({
			vertexShader: VERT,
			fragmentShader: FRAG,
			transparent: true,
			depthWrite: false,
			blending: THREE.AdditiveBlending
		});
		this.mesh = new THREE.Mesh(geo, mat);
		this.mesh.frustumCulled = false;
		this.mesh.renderOrder = 10;
	}

	emit(e: Emit) {
		const i = this.#next;
		this.#next = (this.#next + 1) % this.#n;
		this.#pos.set([e.pos.x, e.pos.y, e.pos.z], i * 3);
		const v = e.vel;
		this.#vel.set(v ? [v.x, v.y, v.z] : [0, 0, 0], i * 3);
		this.#col.set([e.color.r, e.color.g, e.color.b, 1], i * 4);
		this.#base[i] = e.size ?? 0.02;
		this.#life[i] = e.life ?? 1.5;
		this.#age[i] = 0;
		this.#lift[i] = e.lift ?? 0;
		this.#drag[i] = e.drag ?? 0.6;
		this.#swirl[i] = e.swirl ?? 0;
	}

	/** A spherical burst of `count` motes. */
	burst(pos: THREE.Vector3, color: THREE.Color, count: number, speed = 0.35, size = 0.018, life = 1.4) {
		const v = new THREE.Vector3();
		for (let k = 0; k < count; k++) {
			v.randomDirection().multiplyScalar(speed * (0.35 + Math.random() * 0.65));
			this.emit({
				pos,
				vel: v,
				color,
				size: size * (0.6 + Math.random() * 0.8),
				life: life * (0.6 + Math.random() * 0.6),
				drag: 1.6,
				lift: 0.05
			});
		}
	}

	update(dt: number) {
		const p = this.#pos;
		const v = this.#vel;
		for (let i = 0; i < this.#n; i++) {
			const age = this.#age[i];
			if (age === Infinity) continue;
			const life = this.#life[i];
			const a = age + dt;
			if (a >= life) {
				this.#age[i] = Infinity;
				this.#col[i * 4 + 3] = 0;
				this.#size[i] = 0;
				continue;
			}
			this.#age[i] = a;
			const j = i * 3;
			const damp = Math.max(0, 1 - this.#drag[i] * dt);
			v[j] *= damp;
			v[j + 1] = v[j + 1] * damp + this.#lift[i] * dt;
			v[j + 2] *= damp;
			const sw = this.#swirl[i];
			if (sw !== 0) {
				const c = Math.cos(sw * dt);
				const s = Math.sin(sw * dt);
				const vx = v[j];
				const vz = v[j + 2];
				v[j] = vx * c - vz * s;
				v[j + 2] = vx * s + vz * c;
			}
			p[j] += v[j] * dt;
			p[j + 1] += v[j + 1] * dt;
			p[j + 2] += v[j + 2] * dt;
			const t = a / life;
			// Quick fade in, long ease out, with a little twinkle.
			const fade = Math.min(1, t * 10) * (1 - t) * (1 - t);
			const twinkle = 0.8 + 0.2 * Math.sin(a * 23 + i);
			this.#col[i * 4 + 3] = fade * twinkle;
			this.#size[i] = this.#base[i] * (0.6 + 0.4 * (1 - t));
		}
		this.#aPos.needsUpdate = true;
		this.#aCol.needsUpdate = true;
		this.#aSize.needsUpdate = true;
	}

	clear() {
		this.#age.fill(Infinity);
		this.#col.fill(0);
		this.#size.fill(0);
	}
}
