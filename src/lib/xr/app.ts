import * as THREE from 'three';
import { FreePlayViz } from './freeplay';
import { OcarinaGuide } from './guide';
import { XRPanel, type PanelAction, type PanelState } from './panel';
import { Particles } from './particles';
import { StageViz } from './stage';
import { loadFonts, PALETTE } from './textures';

export type XRMode = 'free' | 'stage';

/** Where content sits relative to the head when (re)centred, metres. */
const AHEAD = 1.1;
const BELOW_EYE = 0.14;
/** Preview camera height and the content's place in front of it. */
const PREVIEW_EYE = new THREE.Vector3(0, 1.6, 0);

type Pointer = {
	controller: THREE.XRTargetRaySpace;
	ray: THREE.Line;
	dot: THREE.Mesh;
	source: XRInputSource | null;
	hover: PanelAction | null;
};

/**
 * The AR scene: a content anchor placed in front of the player, holding the
 * Free Play and Stage visualisers and a control panel. Without a headset it
 * renders a flat preview over the page backdrop.
 */
export class OcarinaXR {
	readonly renderer: THREE.WebGLRenderer;
	readonly scene = new THREE.Scene();
	readonly camera: THREE.PerspectiveCamera;
	readonly root = new THREE.Group();
	readonly particles = new Particles();
	readonly free: FreePlayViz;
	readonly stage: StageViz;
	readonly panel = new XRPanel();
	readonly guide = new OcarinaGuide();

	#canvas: HTMLCanvasElement;
	#mode: XRMode = 'free';
	#session: XRSession | null = null;
	#recenter = false;
	#pointers: Pointer[] = [];
	#raycaster = new THREE.Raycaster();
	#mouse: THREE.Vector2 | null = null;
	#last = performance.now();
	#elapsed = 0;
	#resize: ResizeObserver;
	#onAction: (a: PanelAction) => void;
	#onSessionChange: (inXR: boolean) => void;
	#disposed = false;

	static async create(
		canvas: HTMLCanvasElement,
		opts: { onAction: (a: PanelAction) => void; onSessionChange: (inXR: boolean) => void }
	) {
		await loadFonts();
		return new OcarinaXR(canvas, opts);
	}

	private constructor(
		canvas: HTMLCanvasElement,
		opts: { onAction: (a: PanelAction) => void; onSessionChange: (inXR: boolean) => void }
	) {
		this.#canvas = canvas;
		this.#onAction = opts.onAction;
		this.#onSessionChange = opts.onSessionChange;

		this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
		this.renderer.setPixelRatio(Math.min(2, window.devicePixelRatio));
		this.renderer.setClearColor(0x000000, 0);
		this.renderer.outputColorSpace = THREE.SRGBColorSpace;
		this.renderer.xr.enabled = true;
		this.renderer.xr.setReferenceSpaceType('local-floor');

		this.camera = new THREE.PerspectiveCamera(58, 1, 0.05, 50);
		this.camera.position.copy(PREVIEW_EYE);

		this.free = new FreePlayViz(this.particles);
		this.stage = new StageViz(this.particles);
		this.root.add(this.free.group, this.stage.group, this.panel.mesh, this.guide.mesh);
		// The pad guide sits low and to the left, turned towards the player.
		this.guide.mesh.position.set(-0.72, -0.26, 0.2);
		this.guide.mesh.rotation.set(-0.3, 0.42, 0);
		this.panel.mesh.position.set(0, -0.37, 0.16);
		this.panel.mesh.rotation.x = -0.42;
		// The page has its own controls; the panel is only for inside the headset.
		this.panel.mesh.visible = false;
		this.scene.add(this.root, this.particles.mesh);
		this.#placePreview();
		this.setMode('free');

		for (let i = 0; i < 2; i++) this.#addPointer(i);

		this.#resize = new ResizeObserver(() => this.#fit());
		this.#resize.observe(canvas.parentElement ?? canvas);
		this.#fit();

		canvas.addEventListener('pointermove', this.#onMouseMove);
		canvas.addEventListener('pointerleave', this.#onMouseLeave);
		canvas.addEventListener('click', this.#onMouseClick);

		this.renderer.setAnimationLoop(this.#frame);
	}

	get mode() {
		return this.#mode;
	}

	get inXR() {
		return this.#session !== null;
	}

	setMode(mode: XRMode) {
		this.#mode = mode;
		this.free.group.visible = mode === 'free';
		this.stage.group.visible = mode === 'stage';
		if (mode === 'stage') this.free.allOff();
		this.panel.setState({ mode });
	}

	setPanel(s: Partial<PanelState>) {
		this.panel.setState(s);
	}

	recenter() {
		if (this.#session) this.#recenter = true;
		else this.#placePreview();
	}

	#placePreview() {
		this.root.position.set(0, PREVIEW_EYE.y - BELOW_EYE, -AHEAD);
		this.root.rotation.set(0, 0, 0);
	}

	/** Start immersive AR (passthrough). Call from a click handler. */
	async enterAR(): Promise<void> {
		if (this.#session || !navigator.xr) return;
		const session = await navigator.xr.requestSession('immersive-ar', {
			requiredFeatures: ['local-floor'],
			optionalFeatures: ['hand-tracking']
		});
		session.addEventListener('end', this.#onSessionEnd);
		this.renderer.xr.setFoveation(1);
		await this.renderer.xr.setSession(session);
		this.#session = session;
		this.#recenter = true;
		this.panel.mesh.visible = true;
		this.panel.setState({ inXR: true });
		this.#onSessionChange(true);
	}

	async exitAR(): Promise<void> {
		await this.#session?.end().catch(() => {});
	}

	#onSessionEnd = () => {
		this.#session = null;
		this.panel.mesh.visible = false;
		this.panel.setState({ inXR: false });
		this.#placePreview();
		for (const p of this.#pointers) p.source = null;
		this.#fit();
		this.#onSessionChange(false);
	};

	#addPointer(i: number) {
		const controller = this.renderer.xr.getController(i);
		const geo = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(0, 0, 0), new THREE.Vector3(0, 0, -1)]);
		const ray = new THREE.Line(
			geo,
			new THREE.LineBasicMaterial({
				color: PALETTE.goldBright,
				transparent: true,
				opacity: 0.55,
				blending: THREE.AdditiveBlending,
				depthWrite: false
			})
		);
		ray.scale.z = 0.4;
		ray.visible = false;
		const dot = new THREE.Mesh(
			new THREE.CircleGeometry(0.006, 20),
			new THREE.MeshBasicMaterial({ color: '#fff3c4', transparent: true, depthWrite: false, depthTest: false })
		);
		dot.visible = false;
		dot.renderOrder = 30;
		controller.add(ray);
		this.scene.add(controller, dot);
		const p: Pointer = { controller, ray, dot, source: null, hover: null };
		controller.addEventListener('connected', (e) => {
			p.source = (e as unknown as { data: XRInputSource }).data;
		});
		controller.addEventListener('disconnected', () => {
			p.source = null;
			ray.visible = false;
			dot.visible = false;
		});
		controller.addEventListener('select', () => {
			if (p.hover) this.#activate(p.hover);
		});
		this.#pointers.push(p);
	}

	#activate(a: PanelAction) {
		this.panel.press(a);
		this.#onAction(a);
	}

	#panelHit(): THREE.Intersection | null {
		const hits = this.#raycaster.intersectObject(this.panel.mesh, false);
		return hits[0] ?? null;
	}

	#onMouseMove = (e: PointerEvent) => {
		const r = this.#canvas.getBoundingClientRect();
		this.#mouse = new THREE.Vector2(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
	};

	#onMouseLeave = () => {
		this.#mouse = null;
		this.panel.setHover(null);
	};

	#onMouseClick = () => {
		if (this.#session || !this.#mouse) return;
		this.#raycaster.setFromCamera(this.#mouse, this.camera);
		const hit = this.#panelHit();
		const a = hit?.uv ? this.panel.hit(hit.uv) : null;
		if (a) this.#activate(a);
	};

	#fit() {
		if (this.#session) return;
		const host = this.#canvas.parentElement ?? this.#canvas;
		const w = Math.max(1, host.clientWidth);
		const h = Math.max(1, host.clientHeight);
		this.renderer.setSize(w, h, false);
		this.camera.aspect = w / h;
		// Keep the whole staff in view on narrow screens.
		this.camera.fov = w / h < 1 ? 82 : 64;
		this.camera.updateProjectionMatrix();
	}

	#place(frame: XRFrame) {
		const ref = this.renderer.xr.getReferenceSpace();
		const pose = ref ? frame.getViewerPose(ref) : null;
		if (!pose) return;
		this.#recenter = false;
		const { position: p, orientation: o } = pose.transform;
		const fwd = new THREE.Vector3(0, 0, -1).applyQuaternion(new THREE.Quaternion(o.x, o.y, o.z, o.w));
		fwd.y = 0;
		if (fwd.lengthSq() < 1e-4) fwd.set(0, 0, -1);
		fwd.normalize();
		this.root.position.set(p.x + fwd.x * AHEAD, p.y - BELOW_EYE, p.z + fwd.z * AHEAD);
		this.root.rotation.set(0, Math.atan2(-fwd.x, -fwd.z), 0);
	}

	#updatePointers() {
		let anyHover: PanelAction | null = null;
		const m = new THREE.Matrix4();
		for (const p of this.#pointers) {
			const tracked = this.#session && p.source && p.source.targetRayMode === 'tracked-pointer';
			if (!tracked) {
				p.ray.visible = false;
				p.dot.visible = false;
				p.hover = null;
				continue;
			}
			m.identity().extractRotation(p.controller.matrixWorld);
			this.#raycaster.ray.origin.setFromMatrixPosition(p.controller.matrixWorld);
			this.#raycaster.ray.direction.set(0, 0, -1).applyMatrix4(m);
			const hit = this.#panelHit();
			p.hover = hit?.uv ? this.panel.hit(hit.uv) : null;
			p.ray.visible = true;
			p.ray.scale.z = hit ? hit.distance : 0.35;
			(p.ray.material as THREE.LineBasicMaterial).opacity = hit ? 0.9 : 0.4;
			p.dot.visible = Boolean(hit);
			if (hit) {
				p.dot.position.copy(hit.point);
				p.dot.quaternion.copy(this.panel.mesh.getWorldQuaternion(new THREE.Quaternion()));
			}
			anyHover = anyHover ?? p.hover;
		}
		if (!this.#session && this.#mouse) {
			this.#raycaster.setFromCamera(this.#mouse, this.camera);
			const hit = this.#panelHit();
			anyHover = hit?.uv ? this.panel.hit(hit.uv) : null;
			this.#canvas.style.cursor = anyHover ? 'pointer' : '';
		}
		this.panel.setHover(anyHover);
	}

	#frame = (_time: number, frame?: XRFrame) => {
		if (this.#disposed) return;
		const now = performance.now();
		const dt = Math.min(0.05, (now - this.#last) / 1000);
		this.#last = now;
		this.#elapsed += dt;
		if (frame && this.#recenter) this.#place(frame);
		if (!this.#session) {
			const t = this.#elapsed;
			this.camera.position.set(PREVIEW_EYE.x + Math.sin(t * 0.21) * 0.06, PREVIEW_EYE.y + Math.sin(t * 0.17) * 0.02, 0);
			// Aim a little low so the scene sits above the page's Enter AR controls.
			this.camera.lookAt(this.root.position.x, this.root.position.y - 0.04, this.root.position.z);
		}
		this.root.updateMatrixWorld();
		this.#updatePointers();
		if (this.#mode === 'free') this.free.update(dt);
		else this.stage.update(dt);
		this.guide.update(dt);
		this.particles.update(dt);
		this.renderer.render(this.scene, this.camera);
	};

	dispose() {
		this.#disposed = true;
		this.#session?.end().catch(() => {});
		this.renderer.setAnimationLoop(null);
		this.#resize.disconnect();
		this.#canvas.removeEventListener('pointermove', this.#onMouseMove);
		this.#canvas.removeEventListener('pointerleave', this.#onMouseLeave);
		this.#canvas.removeEventListener('click', this.#onMouseClick);
		this.guide.dispose();
		this.renderer.dispose();
	}

	/** Show or hide the ocarina pad guide. */
	setGuide(on: boolean) {
		this.guide.visible = on;
		this.panel.setState({ guide: on });
	}
}
