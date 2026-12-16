<script lang="ts">
	import { resolve } from '$app/paths';
	import { onDestroy } from 'svelte';
	import { PADS, ZELDA_PADS } from '#lib/engine/fingering.ts';
	import { markLearned, padStates, PracticeRun } from '#lib/engine/practice.ts';
	import { pitches, REST } from '#lib/engine/songs.ts';
	import { session } from '#lib/session.svelte.ts';
	import NoteLane from '#lib/ui/NoteLane.svelte';
	import Ocarina from '#lib/ui/Ocarina.svelte';
	import PlayModes from '#lib/ui/PlayModes.svelte';
	import Sparkle from '#lib/ui/Sparkle.svelte';
	import type { PageData } from './$types';

	let { data }: { data: PageData } = $props();

	let phraseIdx = $state(0);
	let index = $state(0);
	let done = $state(false);
	let clean = $state(true);
	let justLearned = $state(false);

	const phrases = $derived.by(() => {
		const song = data.song;
		if (!song) return [];
		const all = pitches(song);
		const bounds = song.phrases?.length ? [0, ...song.phrases, all.length] : [0, all.length];
		const out: { from: number; to: number }[] = [];
		for (let i = 0; i < bounds.length - 1; i++) {
			if (bounds[i] < bounds[i + 1]) out.push({ from: bounds[i], to: bounds[i + 1] });
		}
		return out;
	});

	let run = $state<PracticeRun | null>(null);

	function startPhrase(idx: number) {
		const song = data.song;
		if (!song) return;
		phraseIdx = idx;
		const range = phrases[idx] ?? { from: 0, to: undefined };
		const next = new PracticeRun(song, range.from, range.to);
		run = next;
		index = next.index;
		done = next.done;
		clean = next.clean;
		justLearned = false;
	}

	$effect(() => {
		if (data.song) startPhrase(0);
	});

	const offNote = session.onNote((e) => {
		if (e.type !== 'on' || !run || !data.song) return;
		const res = run.played(e.fingering.midi);
		index = run.index;
		done = run.done;
		clean = run.clean;
		if (res === 'advance' && run.done && run.clean) {
			justLearned = true;
			session.voice.chime('learned');
			markLearned(data.song.id);
		}
	});

	let previewTimers: ReturnType<typeof setTimeout>[] = [];

	function stopPreview() {
		for (const id of previewTimers) clearTimeout(id);
		previewTimers = [];
		session.voice.stop();
	}

	onDestroy(() => {
		offNote();
		stopPreview();
	});

	const target = $derived.by(() => {
		void index;
		void done;
		return run?.target(session.settings.fingering) ?? null;
	});

	const states = $derived.by(() => {
		if (!target) return {};
		const raw = padStates(target, session.mask, session.settings.fingering);
		const out: Partial<Record<(typeof PADS)[number], 'cover' | 'ok' | 'need' | 'lift' | 'touch'>> = {};
		for (const p of PADS) {
			const v = raw[p];
			if (v) out[p] = v;
		}
		return out;
	});

	const activePads = $derived(session.settings.fingering === 'zelda' ? ZELDA_PADS : undefined);



	const activePitches = $derived.by(() => {
		if (!data.song) return [];
		const all = pitches(data.song);
		const range = phrases[phraseIdx];
		return range ? all.slice(range.from, range.to) : all;
	});

	async function listen() {
		const song = data.song;
		if (!song) return;
		stopPreview();
		await session.voice.resume();
		const secPerBeat = 60 / song.bpm;
		let t = 0;
		for (const n of song.notes) {
			const dur = n.beats * secPerBeat;
			if (n.midi !== REST) {
				const midi = n.midi;
				const playDur = Math.max(0.08, dur * 0.88);
				previewTimers.push(
					setTimeout(() => {
						session.voice.playAt(midi, 0, playDur);
					}, t * 1000)
				);
			}
			t += dur;
		}
	}
</script>

<svelte:head><title>{data.song ? data.song.title : 'Practice'} — Ocarina Hero</title></svelte:head>

{#if !data.song}
	<main class="practice">
		<a class="icon-btn" href={resolve('/songbook')} title="Songbook" aria-label="Songbook">←</a>
	</main>
{:else}
	<main class="practice" data-learned={justLearned ? 'true' : undefined}>
		<header class="top">
			<h1>{data.song.title}</h1>
			{#if phrases.length > 1}
				<div class="phrases" aria-label="Phrases">
					{#each phrases as _, i (i)}
						<button
							type="button"
							class="phrase-dot"
							class:active={i === phraseIdx}
							aria-label={`Phrase ${i + 1}`}
							onclick={() => startPhrase(i)}
						>
							{i + 1} / {phrases.length}
						</button>
					{/each}
				</div>
			{/if}
		</header>

		<NoteLane
			pitches={activePitches}
			{index}
			zeldaStaff={session.settings.fingering === 'zelda'}
		/>

		<section class="stage">
			<div class="ocarina-wrap">
				<Ocarina
					size={440}
					{states}
					{activePads}
					labels={session.showKeys ? 'keys' : session.settings.fingering === 'zelda' ? 'zelda' : 'finger'}
					playing={session.play}
					interactive
					oninput={(m, p) => session.setTouchInput(m, p)}
				/>
				<Sparkle active={justLearned} />
			</div>
		</section>

		<nav class="controls" aria-label="Controls">
			<button type="button" class="icon-btn" onclick={listen} title="Listen" aria-label="Listen">
				♪
			</button>
			<button
				type="button"
				class="icon-btn"
				onclick={() => startPhrase(phraseIdx)}
				title={done && !clean ? 'Again' : 'Restart'}
				aria-label={done && !clean ? 'Again' : 'Restart'}
			>
				↺
			</button>
			<a class="icon-btn" href={resolve('/songbook')} title="Songbook" aria-label="Songbook">←</a>
		</nav>

		<PlayModes />
	</main>
{/if}

<style>
	.practice {
		min-height: 100vh;
		display: flex;
		flex-direction: column;
		align-items: center;
		justify-content: space-between;
		padding: 2rem 1.5rem 2.5rem;
		padding-top: max(2rem, var(--status-bar-clearance));
		box-sizing: border-box;
		gap: 1.5rem;
	}

	.top {
		text-align: center;
	}

	h1 {
		margin: 0;
		font-size: clamp(1.5rem, 3.5vw, 2.4rem);
		letter-spacing: 0.08em;
		color: var(--gold-bright);
	}

	.phrases {
		display: flex;
		justify-content: center;
		gap: 0.5rem;
		margin-top: 0.65rem;
	}

	.phrase-dot {
		font-family: var(--font-display), Georgia, serif;
		font-size: 0.75rem;
		padding: 0.25rem 0.65rem;
		border-radius: 999px;
		color: var(--muted);
		background: rgba(36, 25, 10, 0.7);
		border: 1px solid rgba(233, 196, 106, 0.28);
		cursor: pointer;
	}

	.phrase-dot.active {
		color: var(--gold-bright);
		border-color: var(--gold-bright);
	}

	.stage {
		display: flex;
		align-items: center;
		justify-content: center;
		flex-wrap: wrap;
		gap: 2.5rem;
	}

	.ocarina-wrap {
		position: relative;
		display: flex;
		justify-content: center;
	}



	.controls {
		display: flex;
		gap: 1rem;
	}

	.icon-btn {
		display: inline-flex;
		align-items: center;
		justify-content: center;
		width: 3.25rem;
		height: 3.25rem;
		border-radius: 50%;
		font-size: 1.35rem;
		text-decoration: none;
		color: var(--gold-bright);
		background: linear-gradient(180deg, rgba(74, 54, 22, 0.72), rgba(20, 14, 6, 0.92));
		border: 1.5px solid rgba(233, 196, 106, 0.48);
		cursor: pointer;
		transition:
			border-color 150ms ease,
			box-shadow 150ms ease,
			transform 150ms ease;
	}

	.icon-btn:hover {
		border-color: var(--gold-bright);
		box-shadow: 0 0 18px rgba(233, 196, 106, 0.35);
		transform: translateY(-2px);
	}
</style>
