import * as THREE from 'three';
import { DISPLAY_FONT, makeCanvas, makeTexture, PALETTE } from './textures';

export type PanelAction = 'free' | 'stage' | 'prev' | 'next' | 'demo' | 'guide' | 'recenter' | 'exit';

export type PanelState = {
	mode: 'free' | 'stage';
	songTitle: string;
	demoPlaying: boolean;
	inXR: boolean;
	midiReady: boolean;
	/** The ocarina pad guide is showing. */
	guide: boolean;
};

type Button = {
	id: PanelAction | 'title' | 'status';
	x: number;
	y: number;
	w: number;
	h: number;
	label: string;
	icon?: 'prev' | 'next' | 'play' | 'stop';
	active?: boolean;
	hidden?: boolean;
	passive?: boolean;
};

const CW = 1640;
const CH = 210;
/** Panel width in metres. */
export const PANEL_W = 1;

/**
 * A row of controls floating in front of the player, drawn the way the site
 * draws its buttons: bronze gradient, gold hairline, Cinzel caps. It is one
 * mesh; a ray hit's UV says which button it is on.
 */
export class XRPanel {
	readonly mesh: THREE.Mesh;
	#canvas: HTMLCanvasElement;
	#ctx: CanvasRenderingContext2D;
	#tex: THREE.CanvasTexture;
	#buttons: Button[] = [];
	#hover: PanelAction | null = null;
	#pressed: { id: PanelAction; t: number } | null = null;
	#state: PanelState = { mode: 'free', songTitle: '', demoPlaying: false, inXR: false, midiReady: false, guide: true };

	constructor() {
		[this.#canvas, this.#ctx] = makeCanvas(CW, CH);
		this.#tex = makeTexture(this.#canvas);
		this.mesh = new THREE.Mesh(
			new THREE.PlaneGeometry(PANEL_W, (PANEL_W * CH) / CW),
			new THREE.MeshBasicMaterial({ map: this.#tex, transparent: true, depthWrite: false, toneMapped: false })
		);
		this.mesh.renderOrder = 20;
		this.mesh.name = 'xr-panel';
		this.#draw();
	}

	setState(s: Partial<PanelState>) {
		this.#state = { ...this.#state, ...s };
		this.#draw();
	}

	/** The action under a UV coordinate, if any. */
	hit(uv: THREE.Vector2): PanelAction | null {
		const x = uv.x * CW;
		const y = (1 - uv.y) * CH;
		for (const b of this.#buttons) {
			if (b.hidden || b.passive) continue;
			if (x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h) return b.id as PanelAction;
		}
		return null;
	}

	setHover(id: PanelAction | null) {
		if (id === this.#hover) return;
		this.#hover = id;
		this.#draw();
	}

	press(id: PanelAction) {
		this.#pressed = { id, t: performance.now() };
		this.#draw();
		setTimeout(() => {
			this.#pressed = null;
			this.#draw();
		}, 160);
	}

	#layout(): Button[] {
		const s = this.#state;
		const y = 104;
		const h = 78;
		const list: Button[] = [];
		let x = 24;
		const add = (b: Omit<Button, 'x' | 'y' | 'h'>, gap = 14) => {
			list.push({ ...b, x, y, h });
			// Hidden buttons take no room, so the row closes up around them.
			if (!b.hidden) x += b.w + gap;
		};
		add({ id: 'free', label: 'Free Play', w: 230, active: s.mode === 'free' });
		add({ id: 'stage', label: 'Stage', w: 150, active: s.mode === 'stage' }, 24);
		const stage = s.mode === 'stage';
		add({ id: 'prev', label: '', icon: 'prev', w: 78, hidden: !stage });
		add({ id: 'title', label: s.songTitle, w: 260, passive: true, hidden: !stage });
		add({ id: 'next', label: '', icon: 'next', w: 78, hidden: !stage }, 24);
		add({ id: 'demo', label: s.demoPlaying ? 'Stop' : 'Demo', icon: s.demoPlaying ? 'stop' : 'play', w: 175 });
		add({ id: 'guide', label: 'Guide', w: 150, active: s.guide });
		add({ id: 'recenter', label: 'Recenter', w: 210, hidden: !s.inXR });
		add({ id: 'exit', label: 'Exit', w: 120, hidden: !s.inXR });
		// Centre the visible buttons in the panel.
		const shown = list.filter((b) => !b.hidden);
		const right = Math.max(...shown.map((b) => b.x + b.w));
		const shift = (CW - right - 24) / 2;
		for (const b of list) b.x += shift;
		list.push({
			id: 'status',
			x: 24,
			y: 18,
			w: CW - 48,
			h: 62,
			label: s.midiReady ? 'MIDI ready · play your ocarina' : 'No MIDI · exit AR and tap Enable MIDI, or press Demo',
			passive: true
		});
		return list;
	}

	#draw() {
		const ctx = this.#ctx;
		this.#buttons = this.#layout();
		ctx.clearRect(0, 0, CW, CH);

		// Backing plate.
		ctx.beginPath();
		ctx.roundRect(4, 4, CW - 8, CH - 8, 26);
		const plate = ctx.createLinearGradient(0, 0, 0, CH);
		plate.addColorStop(0, 'rgba(36,25,10,0.88)');
		plate.addColorStop(1, 'rgba(13,9,4,0.92)');
		ctx.fillStyle = plate;
		ctx.fill();
		ctx.lineWidth = 3;
		ctx.strokeStyle = 'rgba(233,196,106,0.35)';
		ctx.stroke();

		for (const b of this.#buttons) {
			if (b.hidden) continue;
			if (b.id === 'status') {
				ctx.font = `600 30px ${DISPLAY_FONT}`;
				ctx.textAlign = 'center';
				ctx.textBaseline = 'middle';
				ctx.fillStyle = this.#state.midiReady ? PALETTE.goldBright : PALETTE.muted;
				spaced(ctx, b.label.toUpperCase(), b.x + b.w / 2, b.y + b.h / 2, 3);
				continue;
			}
			if (b.passive) {
				ctx.font = `800 34px ${DISPLAY_FONT}`;
				ctx.textAlign = 'center';
				ctx.textBaseline = 'middle';
				ctx.fillStyle = PALETTE.goldBright;
				fit(ctx, b.label.toUpperCase(), b.x + b.w / 2, b.y + b.h / 2, b.w - 12, 2);
				continue;
			}
			const hover = this.#hover === b.id;
			const pressed = this.#pressed?.id === b.id;
			ctx.save();
			if (pressed) {
				ctx.translate(b.x + b.w / 2, b.y + b.h / 2);
				ctx.scale(0.95, 0.95);
				ctx.translate(-(b.x + b.w / 2), -(b.y + b.h / 2));
			}
			ctx.beginPath();
			ctx.roundRect(b.x, b.y, b.w, b.h, b.icon && !b.label ? b.h / 2 : 12);
			const g = ctx.createLinearGradient(0, b.y, 0, b.y + b.h);
			g.addColorStop(0, b.active ? 'rgba(120,88,32,0.95)' : 'rgba(74,54,22,0.85)');
			g.addColorStop(1, 'rgba(20,14,6,0.95)');
			ctx.fillStyle = g;
			if (b.active || hover) {
				ctx.shadowColor = 'rgba(243,210,122,0.6)';
				ctx.shadowBlur = hover ? 26 : 18;
			}
			ctx.fill();
			ctx.shadowBlur = 0;
			ctx.lineWidth = b.active || hover ? 4 : 2.5;
			ctx.strokeStyle = b.active || hover ? PALETTE.goldBright : 'rgba(233,196,106,0.5)';
			ctx.stroke();

			ctx.fillStyle = b.active || hover ? '#fff3c4' : PALETTE.goldBright;
			const cy = b.y + b.h / 2;
			let tx = b.x + b.w / 2;
			if (b.icon) {
				const ix = b.label ? b.x + 34 : b.x + b.w / 2;
				icon(ctx, b.icon, ix, cy, 13);
				tx = b.x + 54 + (b.w - 54) / 2 - 6;
			}
			if (b.label) {
				ctx.font = `600 31px ${DISPLAY_FONT}`;
				ctx.textAlign = 'center';
				ctx.textBaseline = 'middle';
				// Keep clear padding inside the border; shrink long labels to fit.
				const room = b.icon ? b.w - 54 - 18 : b.w - 36;
				fit(ctx, b.label.toUpperCase(), tx, cy + 1, room, 2.5);
			}
			ctx.restore();
		}
		this.#tex.needsUpdate = true;
	}
}

function icon(ctx: CanvasRenderingContext2D, kind: Button['icon'], x: number, y: number, r: number) {
	ctx.beginPath();
	if (kind === 'play') {
		ctx.moveTo(x - r * 0.6, y - r);
		ctx.lineTo(x + r, y);
		ctx.lineTo(x - r * 0.6, y + r);
	} else if (kind === 'stop') {
		ctx.rect(x - r * 0.8, y - r * 0.8, r * 1.6, r * 1.6);
	} else if (kind === 'prev') {
		ctx.moveTo(x + r * 0.7, y - r);
		ctx.lineTo(x - r * 0.9, y);
		ctx.lineTo(x + r * 0.7, y + r);
	} else {
		ctx.moveTo(x - r * 0.7, y - r);
		ctx.lineTo(x + r * 0.9, y);
		ctx.lineTo(x - r * 0.7, y + r);
	}
	ctx.closePath();
	ctx.fill();
}

/** fillText with letter-spacing, centred on x. */
function spaced(ctx: CanvasRenderingContext2D, text: string, x: number, y: number, spacing: number) {
	const chars = [...text];
	const widths = chars.map((c) => ctx.measureText(c).width);
	const total = widths.reduce((a, b) => a + b, 0) + spacing * (chars.length - 1);
	const align = ctx.textAlign;
	ctx.textAlign = 'left';
	let cx = x - total / 2;
	chars.forEach((c, i) => {
		ctx.fillText(c, cx, y);
		cx += widths[i] + spacing;
	});
	ctx.textAlign = align;
}

function fit(ctx: CanvasRenderingContext2D, text: string, x: number, y: number, maxW: number, spacing: number) {
	const chars = [...text];
	const w = chars.reduce((a, c) => a + ctx.measureText(c).width, 0) + spacing * (chars.length - 1);
	if (w <= maxW) return spaced(ctx, text, x, y, spacing);
	ctx.save();
	ctx.translate(x, y);
	ctx.scale(maxW / w, 1);
	spaced(ctx, text, 0, 0, spacing);
	ctx.restore();
}
