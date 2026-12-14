<script lang="ts">
	import { resolve } from '$app/paths';
	import { page } from '$app/state';
	import { onDestroy, onMount } from 'svelte';
	import { StageFollower } from '#lib/engine/follow.ts';
	import { MotifWatcher } from '#lib/engine/motif.ts';
	import { allSongs, effectiveStage, loadStageOverrides, resolveSetlist, type StageOverrides } from '#lib/engine/setlist.ts';
	import { pitches, type Song } from '#lib/engine/songs.ts';
	import { session } from '#lib/session.svelte.ts';
	import type { OcarinaXR, XRMode } from '#lib/xr/app.ts';
	import type { PanelAction } from '#lib/xr/panel.ts';
	import { MidiSimulator } from '#lib/xr/simulate.ts';
	import { headsetARSupported } from '#lib/xr/support.ts';

	const emulate = page.url.searchParams.has('emulate');

	let canvas: HTMLCanvasElement;
	let app: OcarinaXR | null = null;
	let emulator: { uninstall(): void } | null = null;

	let mode = $state<XRMode>(page.url.searchParams.get('mode') === 'stage' ? 'stage' : 'free');
	let setlist = $state<Song[]>([]);
	let currentIndex = $state(0);
	let arSupport = $state<'checking' | 'yes' | 'no'>('checking');
	let inXR = $state(false);
	let demoPlaying = $state(false);
	const GUIDE_KEY = 'ocarina-hero.xr.guide';
	let guide = $state(readGuide());

	function readGuide(): boolean {
		try {
			return localStorage.getItem(GUIDE_KEY) !== 'off';
		} catch {
			return true;
		}
	}

	function setGuide(on: boolean) {
		guide = on;
		app?.setGuide(on);
		try {
			localStorage.setItem(GUIDE_KEY, on ? 'on' : 'off');
		} catch {
			// Private mode: the choice lasts this visit only.
		}
	}
	let arError = $state<string | null>(null);
	let ready = $state(false);

	let overrides: StageOverrides = {};
	let follower: StageFollower | null = null;
	let watcher: MotifWatcher | null = null;

	const sim = new MidiSimulator((m) => session.midiIn.inject(m));
	const currentSong = $derived(setlist[currentIndex] ?? null);

	function rebuildWatcher() {
		watcher = new MotifWatcher(
			setlist.map((s) => ({ id: s.id, pitches: pitches(s), mode: effectiveStage(s, overrides).triggerMode }))
		);
	}

	function activate(idx: number) {
		if (setlist.length === 0) return;
		currentIndex = ((idx % setlist.length) + setlist.length) % setlist.length;
		const song = setlist[currentIndex];
		follower = new StageFollower(pitches(song));
		watcher?.arm(song.id);
		if (mode === 'stage') {
			const cfg = effectiveStage(song, overrides);
			session.setSongContext({ channel: cfg.channel, transpose: cfg.transpose, voice: cfg.voice });
			if (cfg.program !== null) session.midiOut.program(cfg.channel, cfg.program);
		}
		app?.stage.setSong(song);
		app?.setPanel({ songTitle: song.title });
	}

	function setMode(next: XRMode) {
		stopDemo();
		mode = next;
		app?.setMode(next);
		if (next === 'stage') activate(currentIndex);
		else session.setSongContext(null);
	}

	function stopDemo() {
		sim.stop();
		demoPlaying = false;
		app?.setPanel({ demoPlaying: false });
	}

	function toggleDemo() {
		if (demoPlaying) return stopDemo();
		session.voice.resume().catch(() => {});
		if (mode === 'stage' && currentSong) {
			sim.play(currentSong, { onEnd: () => stopDemo() });
		} else {
			const shuffled = [...setlist].sort(() => Math.random() - 0.5);
			sim.medley(shuffled);
		}
		demoPlaying = true;
		app?.setPanel({ demoPlaying: true });
	}

	function celebrate(song: Song) {
		app?.stage.celebrate(() => {
			follower?.reset();
			watcher?.arm(song.id);
			app?.stage.progress(0);
		});
	}

	function stageNote(midi: number, t: number) {
		if (!app || !follower || !currentSong || app.stage.celebrating) return;
		const total = pitches(currentSong).length;
		const before = follower.index;
		follower.played(midi);
		const after = follower.index;
		if (after > before) app.stage.progress(after);
		else app.stage.miss(midi);

		let done: Song | null = null;
		for (const id of watcher?.played(midi, t) ?? []) {
			if (session.settings.triggerScope === 'current' && id !== currentSong.id) continue;
			const matched = setlist.find((s) => s.id === id);
			if (!matched) continue;
			session.midiOut.trigger(session.settings.triggerChannel, effectiveStage(matched, overrides).triggerNote);
			done = done ?? matched;
		}
		if (!done && after >= total) done = currentSong;
		if (!done) return;
		session.voice.chime('motif');
		if (done.id !== currentSong.id) {
			// Another setlist song was played in full: jump to it, then celebrate.
			activate(setlist.findIndex((s) => s.id === done.id));
		}
		celebrate(done);
	}

	const offNote = session.onNote((e) => {
		if (!app) return;
		if (e.type === 'off') {
			app.free.noteOff(e.midi);
			app.guide.noteOff(e.midi);
			return;
		}
		app.guide.noteOn(e.midi, e.fingering.pads);
		if (mode === 'free') app.free.noteOn(e.fingering.midi, e.midi, e.velocity);
		else stageNote(e.fingering.midi, e.t);
	});

	function onAction(a: PanelAction) {
		if (a === 'free' || a === 'stage') setMode(a);
		else if (a === 'prev' || a === 'next') {
			stopDemo();
			activate(currentIndex + (a === 'next' ? 1 : -1));
		} else if (a === 'demo') toggleDemo();
		else if (a === 'guide') setGuide(!guide);
		else if (a === 'recenter') app?.recenter();
		else if (a === 'exit') app?.exitAR();
	}

	async function enterAR() {
		arError = null;
		session.voice.resume().catch(() => {});
		try {
			await app?.enterAR();
		} catch (err) {
			arError = err instanceof Error ? err.message : String(err);
		}
	}

	let midiRequested = $state(false);
	const midiReady = $derived(session.midi === 'ready');
	const midiInputs = $derived.by(() => {
		// Re-read the port list whenever the MIDI status changes.
		void session.midi;
		return session.midiIn.inputs().map((i) => i.name);
	});
	const onHeadset = $derived(arSupport === 'yes' && !emulate);
	const midiDetail = $derived.by(() => {
		if (session.midi === 'unsupported') return "This browser can't read MIDI. Demo still works.";
		if (midiReady) return midiInputs.length > 0 ? `Listening to ${midiInputs.join(', ')}` : 'MIDI ready';
		const where = onHeadset ? "the headset's USB-C port" : 'this device by USB';
		if (midiRequested) return `No instrument found. Plug the ocarina into ${where}, then check again.`;
		return `Plug it into ${where}, then allow MIDI access.`;
	});

	async function enableMidi() {
		midiRequested = true;
		await session.enableMidi();
	}

	// Read the status before touching `app`: `app?.` skips its arguments while
	// the scene is loading, and then this effect would never track MIDI changes.
	$effect(() => {
		const midiReady = session.midi === 'ready';
		app?.setPanel({ midiReady });
	});

	onMount(() => {
		let cancelled = false;
		// The layout enables MIDI on its own once permission was granted before.
		navigator.permissions
			?.query({ name: 'midi' as PermissionName })
			.then((res) => {
				if (res.state === 'granted') midiRequested = true;
			})
			.catch(() => {});
		const catalog = allSongs();
		setlist = resolveSetlist(catalog);
		overrides = loadStageOverrides();
		rebuildWatcher();
		const wanted = page.url.searchParams.get('song');
		const startIdx = Math.max(0, setlist.findIndex((s) => s.id === wanted));

		(async () => {
			if (emulate) {
				const { installQuest3Emulator } = await import('#lib/xr/emulate.ts');
				emulator = await installQuest3Emulator();
				if (cancelled) {
					emulator.uninstall();
					emulator = null;
					return;
				}
			}
			// The emulator reports a Quest 3 user agent, so it passes this check too.
			const supported = await headsetARSupported();
			if (cancelled) return;
			arSupport = supported ? 'yes' : 'no';
			const { OcarinaXR } = await import('#lib/xr/app.ts');
			if (cancelled) return;
			app = await OcarinaXR.create(canvas, {
				onAction,
				onSessionChange: (v) => {
					inXR = v;
				}
			});
			if (cancelled) {
				app.dispose();
				return;
			}
			// Handy for driving the emulator from devtools.
			if (emulate) (globalThis as Record<string, unknown>).__ocarinaXR = app;
			app.setMode(mode);
			app.setPanel({ midiReady: session.midi === 'ready', demoPlaying });
			app.setGuide(guide);
			activate(startIdx);
			if (mode === 'free') session.setSongContext(null);
			ready = true;
		})().catch((err) => {
			console.error(err);
			arError = err instanceof Error ? err.message : String(err);
		});

		return () => {
			cancelled = true;
		};
	});

	onDestroy(() => {
		offNote();
		sim.stop();
		app?.dispose();
		app = null;
		emulator?.uninstall();
		emulator = null;
		delete (globalThis as Record<string, unknown>).__ocarinaXR;
		session.setSongContext(null);
	});
</script>

<svelte:head><title>AR — Ocarina Hero</title></svelte:head>

<main class="xr-page" class:in-xr={inXR}>
	<div class="viewport">
		<canvas bind:this={canvas} data-testid="xr-canvas"></canvas>
	</div>

	<header class="status-line">
		<a class="pill" href={resolve('/')} title="Home" aria-label="Home">←</a>
		<div class="group" role="group" aria-label="Visualisation">
			<button type="button" class="pill" class:active={mode === 'free'} aria-pressed={mode === 'free'} onclick={() => setMode('free')}>
				Free Play
			</button>
			<button type="button" class="pill" class:active={mode === 'stage'} aria-pressed={mode === 'stage'} onclick={() => setMode('stage')}>
				Stage
			</button>
		</div>
		{#if mode === 'stage' && currentSong}
			<div class="group song" role="group" aria-label="Song">
				<button type="button" class="pill icon" aria-label="Previous song" onclick={() => onAction('prev')}>‹</button>
				<span class="song-title">{currentSong.title}</span>
				<button type="button" class="pill icon" aria-label="Next song" onclick={() => onAction('next')}>›</button>
			</div>
		{/if}
		<button
			type="button"
			class="pill"
			class:active={demoPlaying}
			aria-pressed={demoPlaying}
			title={mode === 'stage' ? 'Simulate the ocarina playing this song over MIDI' : 'Simulate the ocarina playing a medley over MIDI'}
			onclick={toggleDemo}
		>
			{demoPlaying ? '■ Stop' : '▶ Demo'}
		</button>
		<button
			type="button"
			class="pill"
			class:active={guide}
			aria-pressed={guide}
			title="Show which ocarina pads are X, Y, A, L and R"
			onclick={() => setGuide(!guide)}
		>
			Guide
		</button>
	</header>

	<section class="enter" aria-live="polite">
		<h1>{mode === 'stage' ? 'Stage in AR' : 'Free Play in AR'}</h1>
		{#if arSupport !== 'checking'}
			<ol class="steps">
				<li class="step" class:done={midiReady}>
					<span class="num" aria-hidden="true">{midiReady ? '✓' : '1'}</span>
					<div class="body">
						<strong>{midiReady ? 'Ocarina connected' : 'Connect your ocarina'}</strong>
						<span class="detail">{midiDetail}</span>
					</div>
					{#if !midiReady && session.midi !== 'unsupported'}
						<button type="button" class="step-btn primary pulse" onclick={enableMidi}>
							{midiRequested ? 'Check again' : 'Enable MIDI'}
						</button>
					{/if}
				</li>
				{#if arSupport === 'yes'}
					<li class="step">
						<span class="num" aria-hidden="true">2</span>
						<div class="body">
							<strong>Step into AR</strong>
							<span class="detail">
								{midiReady
									? 'Play, and your notes appear around you.'
									: 'Or go in without MIDI and press Demo.'}
							</span>
						</div>
						<button type="button" class="step-btn" class:primary={midiReady} onclick={enterAR} disabled={!ready}>
							Enter AR
						</button>
					</li>
				{/if}
			</ol>
		{/if}
		{#if arSupport === 'yes' && emulate}
			<p class="hint">Emulating a Meta Quest 3 with a synthetic room.</p>
		{:else if arSupport === 'no'}
			<p class="hint">
				Open <strong>ocarinahero.cc/xr</strong> in the Meta Quest Browser to see this around you. The
				preview here shows the same scene; press Demo to hear it.
			</p>
			<a class="link" href="{resolve('/xr')}?emulate{mode === 'stage' ? '&mode=stage' : ''}" data-sveltekit-reload>
				Try it in a Quest 3 emulator
			</a>
		{/if}
		{#if arError}
			<p class="error" role="alert">{arError}</p>
		{/if}
	</section>
</main>

<style>
	.xr-page {
		position: fixed;
		inset: 0;
		overflow: hidden;
	}

	.viewport {
		position: absolute;
		inset: 0;
	}

	canvas {
		display: block;
		width: 100%;
		height: 100%;
	}

	.in-xr .status-line,
	.in-xr .enter {
		visibility: hidden;
	}

	.status-line {
		position: absolute;
		top: 1.25rem;
		left: 1.5rem;
		right: 9rem;
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 0.6rem;
	}

	.group {
		display: inline-flex;
		align-items: center;
		gap: 0.4rem;
	}

	.song-title {
		min-width: 9rem;
		text-align: center;
		font-family: var(--font-display), Georgia, serif;
		font-weight: 800;
		font-size: 0.9rem;
		letter-spacing: 0.08em;
		text-transform: uppercase;
		color: var(--gold-bright);
		text-shadow: 0 1px 0 #000;
	}

	.pill {
		display: inline-flex;
		align-items: center;
		justify-content: center;
		padding: 0.35rem 0.85rem;
		border-radius: 999px;
		text-decoration: none;
		font-family: var(--font-display), Georgia, serif;
		font-size: 0.8rem;
		letter-spacing: 0.06em;
		text-transform: uppercase;
		color: var(--muted);
		background: rgba(36, 25, 10, 0.78);
		border: 1.5px solid rgba(233, 196, 106, 0.3);
		cursor: pointer;
		transition:
			border-color 150ms ease,
			box-shadow 150ms ease,
			color 150ms ease;
	}

	.pill.icon {
		width: 2rem;
		padding: 0.35rem 0;
		font-size: 1rem;
	}

	.pill:hover {
		color: var(--gold-bright);
		border-color: rgba(243, 210, 122, 0.6);
	}

	.pill.active {
		color: var(--gold-bright);
		border-color: var(--gold-bright);
		box-shadow: 0 0 14px rgba(243, 210, 122, 0.4);
	}

	.enter {
		position: absolute;
		left: 50%;
		bottom: 3.2rem;
		transform: translateX(-50%);
		display: flex;
		flex-direction: column;
		align-items: center;
		gap: 0.7rem;
		width: min(30rem, 92vw);
		text-align: center;
	}

	h1 {
		margin: 0;
		font-size: clamp(1.3rem, 3vw, 1.9rem);
		letter-spacing: 0.12em;
		text-transform: uppercase;
		color: var(--gold-bright);
		text-shadow:
			0 2px 0 #000,
			0 0 24px rgba(233, 196, 106, 0.35);
	}




	.steps {
		list-style: none;
		margin: 0.2rem 0 0;
		padding: 0.5rem;
		width: 100%;
		display: flex;
		flex-direction: column;
		gap: 0.35rem;
		background: rgba(20, 14, 6, 0.82);
		border: 1px solid rgba(233, 196, 106, 0.32);
		border-radius: 10px;
		box-shadow: 0 6px 20px rgba(0, 0, 0, 0.5);
		text-align: left;
	}

	.step {
		display: flex;
		align-items: center;
		gap: 0.8rem;
		padding: 0.55rem 0.6rem;
		border-radius: 7px;
	}

	.step + .step {
		border-top: 1px solid rgba(233, 196, 106, 0.14);
	}

	.num {
		flex: none;
		display: grid;
		place-items: center;
		width: 1.9rem;
		height: 1.9rem;
		border-radius: 50%;
		font-family: var(--font-display), Georgia, serif;
		font-weight: 800;
		font-size: 0.95rem;
		color: var(--gold-bright);
		border: 1.5px solid rgba(233, 196, 106, 0.5);
		background: rgba(36, 25, 10, 0.9);
	}

	.step.done .num {
		color: var(--bronze-0);
		background: linear-gradient(180deg, var(--gold-bright), var(--gold-deep));
		border-color: #fff3c4;
		box-shadow: 0 0 12px rgba(243, 210, 122, 0.55);
	}

	.body {
		flex: 1;
		display: flex;
		flex-direction: column;
		gap: 0.1rem;
		min-width: 0;
	}

	.body strong {
		font-family: var(--font-display), Georgia, serif;
		font-weight: 600;
		font-size: 0.92rem;
		letter-spacing: 0.06em;
		text-transform: uppercase;
		color: var(--gold-bright);
	}

	.detail {
		font-size: 1rem;
		line-height: 1.3;
		color: var(--parch);
		opacity: 0.85;
	}

	.step-btn {
		flex: none;
		font-family: var(--font-display), Georgia, serif;
		font-weight: 600;
		font-size: 0.85rem;
		letter-spacing: 0.08em;
		text-transform: uppercase;
		color: var(--muted);
		padding: 0.7rem 1.1rem;
		background: rgba(36, 25, 10, 0.85);
		border: 1.5px solid rgba(233, 196, 106, 0.32);
		border-radius: 6px;
		cursor: pointer;
		transition:
			border-color 160ms ease,
			box-shadow 160ms ease,
			color 160ms ease,
			transform 160ms ease;
	}

	.step-btn.primary {
		color: var(--gold-bright);
		background: linear-gradient(180deg, rgba(74, 54, 22, 0.9), rgba(20, 14, 6, 0.95));
		border-color: rgba(243, 210, 122, 0.75);
		box-shadow:
			inset 0 1px 0 rgba(243, 210, 122, 0.25),
			0 0 18px rgba(233, 196, 106, 0.3);
	}

	.step-btn:hover:not(:disabled) {
		color: var(--gold-bright);
		border-color: var(--gold-bright);
		transform: translateY(-1px);
	}

	.step-btn:disabled {
		opacity: 0.5;
		cursor: progress;
	}

	.pulse {
		animation: beckon 2.2s ease-in-out infinite;
	}

	@keyframes beckon {
		0%,
		100% {
			box-shadow:
				inset 0 1px 0 rgba(243, 210, 122, 0.25),
				0 0 10px rgba(233, 196, 106, 0.2);
		}
		50% {
			box-shadow:
				inset 0 1px 0 rgba(243, 210, 122, 0.35),
				0 0 26px rgba(243, 210, 122, 0.6);
		}
	}

	.hint {
		margin: 0;
		font-size: 1.05rem;
		line-height: 1.45;
		color: var(--parch);
		opacity: 0.9;
		text-shadow: 0 1px 2px #000;
	}

	.link {
		font: inherit;
		font-size: 1rem;
		color: var(--muted);
		background: none;
		border: none;
		padding: 0;
		cursor: pointer;
		text-decoration: underline;
		text-decoration-color: rgba(233, 196, 106, 0.35);
		text-underline-offset: 3px;
	}

	.link:hover {
		color: var(--gold-bright);
	}

	.error {
		margin: 0;
		color: #ff9a8a;
		font-size: 0.95rem;
	}

	@media (max-width: 700px) {
		.status-line {
			right: 1rem;
			top: 4rem;
		}
	}
</style>
