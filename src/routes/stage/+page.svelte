<script lang="ts">
	import { resolve } from '$app/paths';
	import { onDestroy, onMount } from 'svelte';
	import { PAD_BITS, primaryFingering, ZELDA_PADS, type PadId } from '#lib/engine/fingering.ts';
	import { StageFollower } from '#lib/engine/follow.ts';
	import { MotifWatcher } from '#lib/engine/motif.ts';
	import { HORI_BOOK, pitches, stageSettings, validateSong, type Song, type StageSettings } from '#lib/engine/songs.ts';
	import { KEYS, load, save } from '#lib/engine/store.ts';
	import { session } from '#lib/session.svelte.ts';
	import Flourish from '#lib/ui/Flourish.svelte';
	import NoteLane from '#lib/ui/NoteLane.svelte';
	import Ocarina, { type PadState } from '#lib/ui/Ocarina.svelte';
	import PlayModes from '#lib/ui/PlayModes.svelte';
	import Setlist from '#lib/ui/Setlist.svelte';
	import SongStageSettings from '#lib/ui/SongStageSettings.svelte';

	const isObj = (x: unknown): x is Record<string, unknown> =>
		typeof x === 'object' && x !== null && !Array.isArray(x);
	const isStringArr = (x: unknown): x is string[] =>
		Array.isArray(x) && x.every((v) => typeof v === 'string');

	function allSongs(): Song[] {
		const raw = load<unknown[]>(KEYS.mySongs, [], Array.isArray);
		const mine: Song[] = [];
		for (const item of raw) {
			const r = validateSong(item);
			if (typeof r !== 'string') mine.push(r);
		}
		return [...HORI_BOOK, ...mine];
	}

	function resolveSetlist(catalog: Song[]): Song[] {
		const byId = new Map(catalog.map((s) => [s.id, s]));
		const savedIds = load<string[]>(KEYS.setlist, [], isStringArr);
		const list = savedIds.map((id) => byId.get(id)).filter((s): s is Song => Boolean(s));
		return list.length > 0 ? list : [...HORI_BOOK];
	}

	let catalog = $state<Song[]>([]);
	let setlist = $state<Song[]>([]);
	let overrides = $state<Record<string, Partial<StageSettings>>>({});
	let currentIndex = $state(0);
	let followIndex = $state(0);
	let flourishTitle = $state<string | null>(null);
	let editingSong = $state<Song | null>(null);

	let follower: StageFollower | null = null;
	let watcher: MotifWatcher | null = null;
	let flourishTimer: ReturnType<typeof setTimeout> | undefined;
	let lastPedalAt = -Infinity;

	function effectiveStage(song: Song): StageSettings {
		const bookIdx = HORI_BOOK.findIndex((s) => s.id === song.id);
		const base = stageSettings(song, bookIdx >= 0 ? bookIdx : null);
		return { ...base, ...overrides[song.id] };
	}

	const currentSong = $derived(setlist[currentIndex] ?? null);
	const currentPitches = $derived(currentSong ? pitches(currentSong) : []);

	function rebuildWatcher() {
		watcher = new MotifWatcher(
			setlist.map((s) => ({
				id: s.id,
				pitches: pitches(s),
				mode: effectiveStage(s).triggerMode
			}))
		);
	}

	function activateSong(idx: number) {
		if (setlist.length === 0) return;
		currentIndex = ((idx % setlist.length) + setlist.length) % setlist.length;
		const song = setlist[currentIndex];
		const cfg = effectiveStage(song);
		session.setSongContext({ channel: cfg.channel, transpose: cfg.transpose, voice: cfg.voice });
		if (cfg.program !== null) {
			session.midiOut.program(cfg.channel, cfg.program);
		}
		watcher?.arm(song.id);
		follower = new StageFollower(pitches(song));
		followIndex = 0;
	}

	function showFlourish(title: string) {
		flourishTitle = null;
		clearTimeout(flourishTimer);
		requestAnimationFrame(() => {
			flourishTitle = title;
			flourishTimer = setTimeout(() => {
				flourishTitle = null;
			}, 1500);
		});
	}

	function restartSong() {
		if (!currentSong) return;
		watcher?.arm(currentSong.id);
		follower?.reset();
		followIndex = 0;
	}

	const offNote = session.onNote((e) => {
		if (e.type !== 'on' || !currentSong) return;
		if (follower && followIndex >= currentPitches.length && e.fingering.midi === currentPitches[0]) {
			follower.reset();
		}
		follower?.played(e.fingering.midi);
		followIndex = follower?.index ?? 0;

		const fired = watcher?.played(e.fingering.midi, e.t) ?? [];
		for (const id of fired) {
			if (session.settings.triggerScope === 'current' && id !== currentSong.id) continue;
			const matched = setlist.find((s) => s.id === id);
			if (!matched) continue;
			const cfg = effectiveStage(matched);
			session.midiOut.trigger(session.settings.triggerChannel, cfg.triggerNote);
			session.voice.chime('motif');
			showFlourish(matched.title);
		}
	});

	function onKeyDown(e: KeyboardEvent) {
		if (editingSong) return;
		if (e.key === 'ArrowRight') {
			e.preventDefault();
			activateSong(currentIndex + 1);
		} else if (e.key === 'ArrowLeft') {
			e.preventDefault();
			activateSong(currentIndex - 1);
		}
	}

	onMount(() => {
		catalog = allSongs();
		setlist = resolveSetlist(catalog);
		overrides = load<Record<string, Partial<StageSettings>>>(
			KEYS.stage,
			{},
			(x): x is Record<string, Partial<StageSettings>> => isObj(x)
		);
		rebuildWatcher();
		activateSong(0);

		document.documentElement.requestFullscreen?.().catch(() => {});
		window.addEventListener('keydown', onKeyDown);

		// Subscribe to MIDI inputs for learned pedal advances
		let midiAccess: MIDIAccess | null = null;
		const onMidiMsg = (ev: MIDIMessageEvent) => {
			const pedal = session.settings.pedal;
			if (!pedal || !ev.data || ev.data.length < 3) return;
			const status = ev.data[0];
			const d1 = ev.data[1];
			const d2 = ev.data[2];
			const ch = (status & 0x0f) + 1;
			const cmd = status & 0xf0;
			const isMatch =
				pedal.kind === 'note'
					? cmd === 0x90 && d2 > 0 && ch === pedal.channel && d1 === pedal.number
					: cmd === 0xb0 && ch === pedal.channel && d1 === pedal.number && d2 >= 64;
			if (!isMatch) return;
			const now = ev.timeStamp || performance.now();
			if (now - lastPedalAt < 300) return;
			lastPedalAt = now;
			activateSong(currentIndex + 1);
		};

		if (typeof navigator !== 'undefined' && typeof navigator.requestMIDIAccess === 'function') {
			navigator
				.requestMIDIAccess()
				.then((acc) => {
					midiAccess = acc;
					for (const inp of acc.inputs.values()) inp.addEventListener('midimessage', onMidiMsg);
				})
				.catch(() => {});
		}

		return () => {
			window.removeEventListener('keydown', onKeyDown);
			if (midiAccess) {
				for (const inp of midiAccess.inputs.values()) {
					inp.removeEventListener('midimessage', onMidiMsg);
				}
			}
		};
	});

	onDestroy(() => {
		offNote();
		clearTimeout(flourishTimer);
		session.setSongContext(null);
	});

	const nextMidi = $derived(
		currentPitches[Math.min(followIndex, Math.max(0, currentPitches.length - 1))] ?? null
	);

	const cueStates = $derived.by(() => {
		if (nextMidi === null) return {};
		const f = primaryFingering(nextMidi, session.settings.fingering);
		if (!f) return {};
		const out: Partial<Record<PadId, PadState>> = {};
		for (const p of f.pads) out[p] = 'cover';
		if (session.settings.fingering === 'zelda') {
			if ((session.mask & (1 << PAD_BITS.left_thumb)) !== 0) out.left_thumb = 'touch';
			if ((session.mask & (1 << PAD_BITS.right_thumb)) !== 0) out.right_thumb = 'touch';
		}
		return out;
	});

	const activePads = $derived(session.settings.fingering === 'zelda' ? ZELDA_PADS : undefined);

	function handleReorder(ids: string[]) {
		const byId = new Map(setlist.map((s) => [s.id, s]));
		const activeId = currentSong?.id;
		setlist = ids.map((id) => byId.get(id)).filter((s): s is Song => Boolean(s));
		save(KEYS.setlist, ids);
		if (activeId) {
			const idx = setlist.findIndex((s) => s.id === activeId);
			if (idx >= 0) currentIndex = idx;
		}
	}

	function saveOverride(songId: string, patch: Partial<StageSettings>) {
		overrides = { ...overrides, [songId]: patch };
		save(KEYS.stage, overrides);
		rebuildWatcher();
		if (currentSong?.id === songId) activateSong(currentIndex);
	}
</script>

<svelte:head><title>Stage — Ocarina Hero</title></svelte:head>

<Flourish title={flourishTitle} />

{#if editingSong}
	<SongStageSettings
		song={editingSong}
		current={effectiveStage(editingSong)}
		onsave={(patch) => editingSong && saveOverride(editingSong.id, patch)}
		onclose={() => (editingSong = null)}
	/>
{/if}

<main class="stage-page">
	<header class="status-line">
		<a class="pill" href={resolve('/')} title="Home" aria-label="Home">←</a>
		<button
			type="button"
			class="pill"
			onclick={() =>
				session.update({
					triggerScope: session.settings.triggerScope === 'current' ? 'any' : 'current'
				})}
		>
			{session.settings.triggerScope === 'current' ? 'Current' : 'Any'}
		</button>
		<button type="button" class="pill" onclick={restartSong} title="Restart" aria-label="Restart">
			↺
		</button>
		<button
			type="button"
			class="pill"
			onclick={() => {
				watcher?.arm();
				if (followIndex >= currentPitches.length) {
					follower?.reset();
					followIndex = 0;
				}
			}}
		>
			Arm
		</button>
	</header>

	<div class="workspace">
		{#if currentSong}
			<Setlist
				songs={setlist}
				currentId={currentSong.id}
				onselect={(id) => {
					const idx = setlist.findIndex((s) => s.id === id);
					if (idx >= 0) activateSong(idx);
				}}
				onreorder={handleReorder}
				onconfigure={(s) => (editingSong = s)}
			/>

			<section class="centre">
				<h1>{currentSong.title}</h1>

				<div class="cue">
					<Ocarina
						size={400}
						states={cueStates}
						{activePads}
						labels={session.settings.fingering === 'zelda' ? 'zelda' : 'finger'}
						playing={session.play}
					/>
				</div>

				<NoteLane
					pitches={currentPitches}
					index={followIndex}
					zeldaStaff={session.settings.fingering === 'zelda'}
				/>

				<PlayModes />
			</section>
		{/if}
	</div>
</main>

<style>
	.stage-page {
		min-height: 100vh;
		display: flex;
		flex-direction: column;
		padding: 1.25rem 1.5rem 2rem;
		box-sizing: border-box;
		gap: 1.25rem;
	}

	.status-line {
		display: flex;
		align-items: center;
		gap: 0.6rem;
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
		color: var(--gold-bright);
		background: rgba(36, 25, 10, 0.78);
		border: 1px solid rgba(233, 196, 106, 0.42);
		cursor: pointer;
	}

	.workspace {
		flex: 1;
		display: flex;
		gap: 2rem;
		align-items: center;
	}

	.centre {
		flex: 1;
		display: flex;
		flex-direction: column;
		align-items: center;
		justify-content: center;
		gap: 2rem;
	}

	h1 {
		margin: 0;
		font-size: clamp(1.75rem, 4vw, 3rem);
		letter-spacing: 0.1em;
		text-transform: uppercase;
		color: var(--gold-bright);
		text-align: center;
	}

	.cue {
		display: flex;
		align-items: center;
		justify-content: center;
	}
</style>
