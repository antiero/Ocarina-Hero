<script lang="ts">
	import { resolve } from '$app/paths';
	import { noteName, PAD_BITS, PADS, ZELDA_PADS, type PadId } from '#lib/engine/fingering.ts';
	import { type VoiceId } from '#lib/engine/voice.ts';
	import { session } from '#lib/session.svelte.ts';
	import Dial from '#lib/ui/Dial.svelte';
	import Ocarina, { type PadState } from '#lib/ui/Ocarina.svelte';
	import PlayModes from '#lib/ui/PlayModes.svelte';

	const VOICES_LIST: { id: VoiceId; glyph: string; label: string }[] = [
		{ id: 'sample', glyph: '◐', label: 'Ocarina' },
		{ id: 'warm', glyph: '◠', label: 'Warm' },
		{ id: 'glassy', glyph: '◇', label: 'Glassy' },
		{ id: 'bass', glyph: '◡', label: 'Bass' }
	];

	const activePads = $derived(session.settings.fingering === 'zelda' ? ZELDA_PADS : undefined);

	const padStates = $derived.by(() => {
		const map: Partial<Record<PadId, PadState>> = {};
		for (const pad of PADS) {
			if (activePads && !activePads.has(pad)) continue;
			if ((session.mask & (1 << PAD_BITS[pad])) !== 0) {
				map[pad] = 'touch';
			}
		}
		return map;
	});
</script>

<svelte:head><title>Play — Ocarina Hero</title></svelte:head>

<main class="play">
	<header class="top">
		<a class="icon-btn" href={resolve('/')} title="Home" aria-label="Home">←</a>
		<a class="icon-btn" href={resolve('/settings')} title="Settings" aria-label="Settings">⚙</a>
	</header>

	<div class="note-display" class:sounding={Boolean(session.sounding)}>
		{#if session.sounding}
			{noteName(session.sounding.midi)}
		{:else if session.held}
			<span class="held">{noteName(session.held.midi)}</span>
		{:else}
			<span class="idle">·</span>
		{/if}
	</div>

	<div class="ocarina-stage" class:playing={session.play}>
		<Ocarina
			size={440}
			states={padStates}
			{activePads}
			labels={session.showKeys ? 'keys' : session.settings.fingering === 'zelda' ? 'zelda' : 'finger'}
			playing={session.play}
			interactive
			oninput={(m, p) => session.setTouchInput(m, p)}
		/>
	</div>

	<footer class="bar">
		<div class="voices" role="group" aria-label="Voices">
			{#each VOICES_LIST as v (v.id)}
				<button
					type="button"
					class="voice-btn"
					class:active={session.settings.voice === v.id}
					title={v.label}
					aria-label={v.label}
					onclick={() => session.update({ voice: v.id, voiceOn: true })}
				>
					{v.glyph}
				</button>
			{/each}
		</div>

		<Dial
			label="Volume"
			value={session.settings.volume}
			min={0}
			max={1}
			step={0.05}
			onchange={(v) => session.update({ volume: v })}
		/>

		<PlayModes />
	</footer>
</main>

<style>
	.play {
		min-height: 100vh;
		display: flex;
		flex-direction: column;
		align-items: center;
		justify-content: space-between;
		padding: 1.5rem 1.5rem 2.5rem;
		box-sizing: border-box;
	}

	.top {
		width: 100%;
		max-width: 60rem;
		display: flex;
		justify-content: flex-start;
		gap: 0.75rem;
	}

	.icon-btn {
		display: inline-flex;
		align-items: center;
		justify-content: center;
		width: 2.6rem;
		height: 2.6rem;
		border-radius: 50%;
		text-decoration: none;
		font-size: 1.15rem;
		color: var(--gold-bright);
		background: rgba(36, 25, 10, 0.78);
		border: 1.5px solid rgba(233, 196, 106, 0.42);
	}

	.note-display {
		font-family: var(--font-display), Georgia, serif;
		font-weight: 800;
		font-size: clamp(3.5rem, 9vw, 6rem);
		line-height: 1;
		min-height: 6rem;
		display: flex;
		align-items: center;
		color: var(--gold-bright);
		transition: text-shadow 140ms ease;
	}

	.note-display.sounding {
		text-shadow:
			0 2px 0 #000,
			0 0 36px rgba(243, 210, 122, 0.75);
	}

	.held {
		opacity: 0.35;
	}

	.idle {
		opacity: 0.2;
	}

	.ocarina-stage {
		transition: filter 180ms ease;
	}

	.ocarina-stage.playing {
		filter: drop-shadow(0 0 28px rgba(91, 140, 255, 0.6));
	}

	.bar {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: center;
		gap: 1.5rem;
	}

	.voices {
		display: flex;
		gap: 0.65rem;
	}

	.voice-btn {
		width: 2.75rem;
		height: 2.75rem;
		border-radius: 50%;
		font-size: 1.2rem;
		color: var(--muted);
		background: rgba(36, 25, 10, 0.78);
		border: 1.5px solid rgba(233, 196, 106, 0.28);
		cursor: pointer;
	}

	.voice-btn.active {
		color: var(--gold-bright);
		border-color: var(--gold-bright);
		box-shadow: 0 0 14px rgba(243, 210, 122, 0.4);
	}

	@media (pointer: coarse) {
		.icon-btn,
		.voice-btn {
			min-width: 44px;
			min-height: 44px;
		}
	}
</style>
