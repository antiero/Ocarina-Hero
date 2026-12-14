import * as THREE from 'three';

/** Site palette (src/app.css), for canvas drawing. */
export const PALETTE = {
	bronze0: '#0d0904',
	bronze1: '#24190a',
	bronze2: '#4a3616',
	gold: '#e9c46a',
	goldBright: '#f3d27a',
	goldDeep: '#c9962f',
	parch: '#f1dfb0',
	muted: '#b89a5a'
} as const;

export const DISPLAY_FONT = "'Cinzel', Georgia, serif";
export const BODY_FONT = "'Cormorant Garamond', Georgia, serif";

/** Wait for the site's fonts so canvas text draws in Cinzel, not a fallback. */
export async function loadFonts(): Promise<void> {
	if (typeof document === 'undefined' || !document.fonts) return;
	await Promise.all([
		document.fonts.load(`800 64px ${DISPLAY_FONT}`),
		document.fonts.load(`600 64px ${DISPLAY_FONT}`),
		document.fonts.load(`700 64px ${BODY_FONT}`)
	]).catch(() => {});
}

function canvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
	const c = document.createElement('canvas');
	c.width = w;
	c.height = h;
	const ctx = c.getContext('2d');
	if (!ctx) throw new Error('2D canvas unavailable');
	return [c, ctx];
}

function texture(c: HTMLCanvasElement): THREE.CanvasTexture {
	const t = new THREE.CanvasTexture(c);
	t.colorSpace = THREE.SRGBColorSpace;
	t.anisotropy = 4;
	return t;
}

let glow: THREE.Texture | null = null;

/** A soft white radial glow, tinted by material colour and blended additively. */
export function glowTexture(): THREE.Texture {
	if (glow) return glow;
	const [c, ctx] = canvas(128, 128);
	const g = ctx.createRadialGradient(64, 64, 0, 64, 64, 64);
	g.addColorStop(0, 'rgba(255,255,255,1)');
	g.addColorStop(0.18, 'rgba(255,255,255,0.75)');
	g.addColorStop(0.45, 'rgba(255,255,255,0.22)');
	g.addColorStop(1, 'rgba(255,255,255,0)');
	ctx.fillStyle = g;
	ctx.fillRect(0, 0, 128, 128);
	glow = texture(c);
	return glow;
}

const glyphCache = new Map<string, THREE.Texture>();

/**
 * A note glyph: a coloured disc with a bright rim and the button letter in
 * Cinzel, matching the staff dots on the Stage page.
 */
export function glyphTexture(label: string, color: string): THREE.Texture {
	const key = `${label}|${color}`;
	const hit = glyphCache.get(key);
	if (hit) return hit;
	const S = 256;
	const [c, ctx] = canvas(S, S);
	const r = S * 0.4;
	ctx.translate(S / 2, S / 2);

	const halo = ctx.createRadialGradient(0, 0, r * 0.8, 0, 0, S / 2);
	halo.addColorStop(0, color + 'aa');
	halo.addColorStop(1, color + '00');
	ctx.fillStyle = halo;
	ctx.fillRect(-S / 2, -S / 2, S, S);

	const body = ctx.createRadialGradient(-r * 0.3, -r * 0.35, r * 0.1, 0, 0, r);
	body.addColorStop(0, '#ffffff');
	body.addColorStop(0.25, color);
	body.addColorStop(1, shade(color, 0.45));
	ctx.beginPath();
	ctx.arc(0, 0, r, 0, Math.PI * 2);
	ctx.fillStyle = body;
	ctx.fill();
	ctx.lineWidth = S * 0.035;
	ctx.strokeStyle = '#fff3c4';
	ctx.stroke();

	const size = label.length > 1 ? S * 0.3 : S * 0.42;
	ctx.font = `800 ${size}px ${DISPLAY_FONT}`;
	ctx.textAlign = 'center';
	ctx.textBaseline = 'middle';
	ctx.lineWidth = S * 0.04;
	ctx.strokeStyle = 'rgba(13,9,4,0.85)';
	ctx.strokeText(label, 0, S * 0.02);
	ctx.fillStyle = '#ffffff';
	ctx.fillText(label, 0, S * 0.02);

	const t = texture(c);
	glyphCache.set(key, t);
	return t;
}

function shade(hex: string, k: number): string {
	const n = parseInt(hex.slice(1), 16);
	const r = Math.round(((n >> 16) & 255) * k);
	const g = Math.round(((n >> 8) & 255) * k);
	const b = Math.round((n & 255) * k);
	return `#${((r << 16) | (g << 8) | b).toString(16).padStart(6, '0')}`;
}

export type TextOpts = {
	size?: number;
	weight?: number;
	font?: string;
	color?: string;
	glow?: string;
	letterSpacing?: number;
	upper?: boolean;
	maxWidth?: number;
};

/**
 * Title text in the site's heading style: Cinzel caps, gold, dark drop
 * shadow and a warm glow. Returns the texture and its aspect ratio.
 */
export function textTexture(text: string, opts: TextOpts = {}): { tex: THREE.CanvasTexture; aspect: number } {
	const size = opts.size ?? 96;
	const weight = opts.weight ?? 800;
	const font = opts.font ?? DISPLAY_FONT;
	const spacing = opts.letterSpacing ?? 0.12;
	const str = opts.upper === false ? text : text.toUpperCase();

	const [, probe] = canvas(8, 8);
	probe.font = `${weight} ${size}px ${font}`;
	const chars = [...str];
	const widths = chars.map((ch) => probe.measureText(ch).width);
	const textW = widths.reduce((a, b) => a + b, 0) + spacing * size * (chars.length - 1);
	const pad = size * 0.6;
	const w = Math.ceil(Math.min(opts.maxWidth ?? 4096, textW + pad * 2));
	const h = Math.ceil(size * 1.9);
	const [c, ctx] = canvas(w, h);
	const scale = Math.min(1, (w - pad * 2) / textW);
	ctx.font = `${weight} ${size}px ${font}`;
	ctx.textBaseline = 'middle';

	const draw = (fill: string | CanvasGradient, dy: number, blur: number, shadow: string) => {
		ctx.save();
		ctx.translate(w / 2 - (textW * scale) / 2, h / 2 + dy);
		ctx.scale(scale, 1);
		ctx.shadowBlur = blur;
		ctx.shadowColor = shadow;
		ctx.fillStyle = fill;
		let x = 0;
		chars.forEach((ch, i) => {
			ctx.fillText(ch, x, 0);
			x += widths[i] + spacing * size;
		});
		ctx.restore();
	};

	draw('#000', size * 0.04, 0, 'transparent');
	const grad = ctx.createLinearGradient(0, h * 0.25, 0, h * 0.75);
	grad.addColorStop(0, opts.color ?? '#fff3c4');
	grad.addColorStop(0.55, opts.color ?? PALETTE.goldBright);
	grad.addColorStop(1, opts.color ?? PALETTE.goldDeep);
	draw(grad, 0, size * 0.35, opts.glow ?? 'rgba(243,210,122,0.75)');

	return { tex: texture(c), aspect: w / h };
}

/** A plane mesh showing text, `height` metres tall. */
export function textMesh(text: string, height: number, opts: TextOpts = {}): THREE.Mesh {
	const { tex, aspect } = textTexture(text, opts);
	const mat = new THREE.MeshBasicMaterial({
		map: tex,
		transparent: true,
		depthWrite: false,
		toneMapped: false
	});
	const mesh = new THREE.Mesh(new THREE.PlaneGeometry(height * aspect, height), mat);
	mesh.userData.aspect = aspect;
	return mesh;
}

/** Swap a text mesh's string in place, keeping its height. */
export function setText(mesh: THREE.Mesh, text: string, height: number, opts: TextOpts = {}) {
	const mat = mesh.material as THREE.MeshBasicMaterial;
	const { tex, aspect } = textTexture(text, opts);
	mat.map?.dispose();
	mat.map = tex;
	mat.needsUpdate = true;
	mesh.geometry.dispose();
	mesh.geometry = new THREE.PlaneGeometry(height * aspect, height);
}

/**
 * The bronze card behind the staff: the site's dark gradient panel with a
 * gold hairline border and soft corner flourishes.
 */
export function cardTexture(w: number, h: number): THREE.CanvasTexture {
	const [c, ctx] = canvas(w, h);
	const r = h * 0.08;
	const path = () => {
		ctx.beginPath();
		ctx.roundRect(6, 6, w - 12, h - 12, r);
	};
	const g = ctx.createLinearGradient(0, 0, 0, h);
	g.addColorStop(0, 'rgba(74,54,22,0.78)');
	g.addColorStop(1, 'rgba(20,14,6,0.9)');
	path();
	ctx.fillStyle = g;
	ctx.fill();
	ctx.lineWidth = 4;
	ctx.strokeStyle = 'rgba(233,196,106,0.55)';
	ctx.stroke();
	ctx.beginPath();
	ctx.roundRect(16, 16, w - 32, h - 32, r * 0.8);
	ctx.lineWidth = 1.5;
	ctx.strokeStyle = 'rgba(243,210,122,0.18)';
	ctx.stroke();
	for (const [x, y] of [
		[28, 28],
		[w - 28, 28],
		[28, h - 28],
		[w - 28, h - 28]
	]) {
		ctx.save();
		ctx.translate(x, y);
		ctx.rotate(Math.PI / 4);
		ctx.fillStyle = 'rgba(243,210,122,0.6)';
		ctx.fillRect(-6, -6, 12, 12);
		ctx.restore();
	}
	return texture(c);
}

export { canvas as makeCanvas, texture as makeTexture };
