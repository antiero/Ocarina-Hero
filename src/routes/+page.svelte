<script lang="ts">
	import { resolve } from '$app/paths';
	import { PAD_BITS, PADS, type PadId } from '#lib/engine/fingering.ts';
	import { session } from '#lib/session.svelte.ts';
	import Ocarina, { type PadState } from '#lib/ui/Ocarina.svelte';

	const padStates = $derived.by(() => {
		const map: Partial<Record<PadId, PadState>> = {};
		for (const pad of PADS) {
			if ((session.mask & (1 << PAD_BITS[pad])) !== 0) {
				map[pad] = 'touch';
			}
		}
		return map;
	});
</script>

<svelte:head><title>Ocarina Hero</title></svelte:head>

<main class="home">
	<h1>Ocarina Hero</h1>

	<div class="hero-ocarina" class:playing={session.play}>
		<Ocarina size={360} states={padStates} />
	</div>

	{#if session.hid === 'unsupported'}
		<p class="unsupported" role="status">
			Please use a browser with WebHID + WebMIDI support.
			e.g. Chrome, Edge, Opera, Brave
		</p>
		<a class="choice" href={resolve('/songbook')}>Songbook</a>
	{:else if session.hid !== 'connected'}
		<button type="button" class="connect-btn" onclick={() => session.connect()}>
			Connect your ocarina
		</button>
		<a class="browse-link" href={resolve('/songbook')}>Songbook</a>
	{:else}
		<nav class="choices" aria-label="Modes">
			<a class="choice" href={resolve('/songbook')}>Songbook</a>
			<a class="choice" href={resolve('/play')}>Play</a>
			<a class="choice" href={resolve('/stage')}>Stage</a>
		</nav>
	{/if}
</main>

<style>
	.home {
		min-height: 100vh;
		display: flex;
		flex-direction: column;
		align-items: center;
		justify-content: center;
		gap: 2.25rem;
		padding: 2rem 1.5rem;
		box-sizing: border-box;
	}

	h1 {
		font-size: clamp(2rem, 5vw, 3.6rem);
		letter-spacing: 0.12em;
		text-transform: uppercase;
		margin: 0;
		color: var(--gold-bright);
		text-shadow:
			0 2px 0 #000,
			0 0 24px rgba(233, 196, 106, 0.35);
	}

	.hero-ocarina {
		transition: filter 180ms ease;
	}

	.hero-ocarina.playing {
		filter: drop-shadow(0 0 24px rgba(91, 140, 255, 0.55));
	}

	.unsupported {
		margin: 0;
		max-width: 26rem;
		text-align: center;
		font-size: 1.15rem;
		line-height: 1.5;
		color: var(--parch);
		opacity: 0.9;
	}

	.connect-btn,
	.choice {
		font-family: var(--font-display), Georgia, serif;
		font-weight: 600;
		letter-spacing: 0.08em;
		text-transform: uppercase;
		text-decoration: none;
		color: var(--gold-bright);
		background: linear-gradient(180deg, rgba(74, 54, 22, 0.72), rgba(20, 14, 6, 0.92));
		border: 1.5px solid rgba(233, 196, 106, 0.48);
		border-radius: 6px;
		box-shadow:
			inset 0 1px 0 rgba(243, 210, 122, 0.2),
			0 6px 20px rgba(0, 0, 0, 0.55);
		cursor: pointer;
		transition:
			border-color 160ms ease,
			box-shadow 160ms ease,
			transform 160ms ease;
	}

	.connect-btn {
		font-size: 1.05rem;
		padding: 0.9rem 2rem;
	}

	.browse-link {
		font-family: var(--font-display), Georgia, serif;
		font-size: 0.9rem;
		letter-spacing: 0.1em;
		text-transform: uppercase;
		text-decoration: none;
		color: var(--muted);
		transition: color 150ms ease;
	}

	.browse-link:hover {
		color: var(--gold-bright);
	}

	.choices {
		display: flex;
		flex-wrap: wrap;
		justify-content: center;
		gap: 1.25rem;
	}

	.choice {
		font-size: 1.25rem;
		min-width: 9.5rem;
		padding: 1.15rem 2rem;
		text-align: center;
	}

	.connect-btn:hover,
	.choice:hover {
		border-color: var(--gold-bright);
		box-shadow:
			inset 0 1px 0 rgba(243, 210, 122, 0.35),
			0 0 22px rgba(233, 196, 106, 0.28);
		transform: translateY(-2px);
	}
</style>
