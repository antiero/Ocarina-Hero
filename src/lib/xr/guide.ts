import * as THREE from 'three';
import type { PadId } from '../engine/fingering';
import { OCARINA_BODY_PATH, OCARINA_MOUTH_PATH, OCARINA_VIEWBOX, PADS_GEOM } from '../ui/ocarina-shape';
import { ZELDA_GLOW } from './notestyle';
import { DISPLAY_FONT, makeCanvas, makeTexture, PALETTE } from './textures';

/** Canvas pixels per viewBox unit. */
const S = 6;
const PAD = 14;
const CW = OCARINA_VIEWBOX.w * S + PAD * 2;
const CH = OCARINA_VIEWBOX.h * S + PAD * 2;
/** Guide width in metres. */
export const GUIDE_W = 0.36;

/** Seconds for a lit pad to fade after its note ends. */
const FADE = 0.45;

function padColor(zelda: string): string | null {
	return (ZELDA_GLOW as Record<string, string>)[zelda] ?? null;
}

/**
 * A small, translucent ocarina floating beside the scene. Each note pad is
 * labelled with its Zelda button in that button's colour (the real HORI pads
 * are blank), and the pads of the note being played light up.
 */
export class OcarinaGuide {
	readonly mesh: THREE.Mesh;
	#ctx: CanvasRenderingContext2D;
	#tex: THREE.CanvasTexture;
	/** Lit level per pad, 0..1. */
	#level = new Map<PadId, number>();
	/** Pads held down, per sounding output note. */
	#held = new Map<number, ReadonlySet<PadId>>();
	#dirty = true;

	constructor() {
		const [canvas, ctx] = makeCanvas(CW, CH);
		this.#ctx = ctx;
		this.#tex = makeTexture(canvas);
		this.mesh = new THREE.Mesh(
			new THREE.PlaneGeometry(GUIDE_W, (GUIDE_W * CH) / CW),
			new THREE.MeshBasicMaterial({
				map: this.#tex,
				transparent: true,
				opacity: 0.9,
				depthWrite: false,
				toneMapped: false
			})
		);
		this.mesh.renderOrder = 15;
		this.mesh.name = 'xr-ocarina-guide';
		this.#draw();
	}

	get visible() {
		return this.mesh.visible;
	}

	set visible(v: boolean) {
		this.mesh.visible = v;
	}

	noteOn(outMidi: number, pads: ReadonlySet<PadId>) {
		this.#held.set(outMidi, pads);
		for (const p of pads) this.#level.set(p, 1);
		this.#dirty = true;
	}

	noteOff(outMidi: number) {
		this.#held.delete(outMidi);
	}

	allOff() {
		this.#held.clear();
	}

	update(dt: number) {
		const held = new Set<PadId>();
		for (const pads of this.#held.values()) for (const p of pads) held.add(p);
		for (const [p, v] of this.#level) {
			if (held.has(p)) continue;
			const next = v - dt / FADE;
			if (next <= 0) this.#level.delete(p);
			else this.#level.set(p, next);
			this.#dirty = true;
		}
		if (this.#dirty && this.mesh.visible) this.#draw();
	}

	#draw() {
		this.#dirty = false;
		const ctx = this.#ctx;
		ctx.clearRect(0, 0, CW, CH);
		ctx.save();
		ctx.translate(PAD, PAD);
		ctx.scale(S, S);

		// Mouthpiece and body: the HORI blue, dimmed so passthrough shows through.
		const mouth = new Path2D(OCARINA_MOUTH_PATH);
		ctx.fillStyle = 'rgba(150,160,172,0.32)';
		ctx.fill(mouth);
		ctx.lineWidth = 0.5;
		ctx.strokeStyle = 'rgba(233,196,106,0.45)';
		ctx.stroke(mouth);

		const body = new Path2D(OCARINA_BODY_PATH);
		const g = ctx.createLinearGradient(0, 8, 0, 60);
		g.addColorStop(0, 'rgba(70,110,220,0.42)');
		g.addColorStop(1, 'rgba(15,40,120,0.5)');
		ctx.fillStyle = g;
		ctx.fill(body);
		ctx.lineWidth = 0.6;
		ctx.strokeStyle = 'rgba(233,196,106,0.7)';
		ctx.stroke(body);

		for (const pad of PADS_GEOM) {
			const lit = this.#level.get(pad.id) ?? 0;
			const color = padColor(pad.zelda);
			ctx.beginPath();
			ctx.arc(pad.cx, pad.cy, pad.r, 0, Math.PI * 2);
			if (lit > 0 && color) {
				ctx.save();
				ctx.shadowColor = color;
				ctx.shadowBlur = 5 * S * lit;
				ctx.globalAlpha = 0.25 + 0.75 * lit;
				ctx.fillStyle = color;
				ctx.fill();
				ctx.restore();
			} else {
				ctx.fillStyle = 'rgba(8,14,40,0.72)';
				ctx.fill();
			}
			ctx.lineWidth = color ? 0.7 : 0.45;
			ctx.strokeStyle = color ?? 'rgba(184,154,90,0.6)';
			ctx.stroke();

			const size = Math.max(4.2, pad.r * 1.2);
			ctx.font = `700 ${size}px ${DISPLAY_FONT}`;
			ctx.textAlign = 'center';
			ctx.textBaseline = 'middle';
			ctx.fillStyle = lit > 0.5 ? PALETTE.bronze0 : (color ?? PALETTE.muted);
			ctx.fillText(pad.zelda, pad.cx, pad.cy + 0.4);
		}
		ctx.restore();
		this.#tex.needsUpdate = true;
	}

	dispose() {
		this.#tex.dispose();
		this.mesh.geometry.dispose();
		(this.mesh.material as THREE.Material).dispose();
	}
}
