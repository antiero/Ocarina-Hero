<script lang="ts">
	import { asset, resolve } from '$app/paths';
	import { PAD_BITS, PADS, type PadId } from '#lib/engine/fingering.ts';
	import { session } from '#lib/session.svelte.ts';
	import Ocarina, { type PadState } from '#lib/ui/Ocarina.svelte';
	import { onMount } from 'svelte';
	import { headsetARSupported } from '#lib/xr/support.ts';

	let arSupported = $state(false);
	onMount(() => {
		headsetARSupported().then((ok) => (arSupported = ok));
	});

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
		<Ocarina
			size={360}
			states={padStates}
			labels={session.showKeys ? 'keys' : session.settings.fingering === 'zelda' ? 'zelda' : 'finger'}
			playing={session.play}
			interactive
			oninput={(m, p) => session.setTouchInput(m, p)}
		/>
	</div>

	<nav class="choices" aria-label="Modes">
		<a class="choice" href={resolve('/songbook')}>Songbook</a>
		<a class="choice" href={resolve('/play')}>Play</a>
		<a class="choice" href={resolve('/stage')}>Stage</a>
		{#if arSupported}
			<a class="choice" href={resolve('/xr')} title="See your notes around you in mixed reality">AR</a>
		{/if}
	</nav>

	{#if session.hid === 'unsupported'}
		<p class="unsupported" role="status">
			Please use a browser with WebHID + WebMIDI support for USB ocarina.
			You can still play with touch, keyboard, or MIDI above.
		</p>
		{#if session.midi === 'off'}
			<button type="button" class="connect-btn secondary" onclick={() => session.enableMidi()}>
				Enable MIDI
			</button>
		{/if}
	{:else if session.hid !== 'connected' && session.midi !== 'ready'}
		<div class="connect-row">
			<button type="button" class="connect-btn" onclick={() => session.connect()}>
				Connect USB ocarina
			</button>
			{#if session.midi === 'off'}
				<button type="button" class="connect-btn" onclick={() => session.enableMidi()}>
					Enable MIDI
				</button>
			{/if}
		</div>
		<details class="port-hint">
			<summary>Where's the USB-C port?</summary>
			<div class="port-hint-body">
				<img
					src={asset('usb-c-port.webp')}
					alt="The ocarina's open battery compartment, with the USB-C port at the pointed end next to the battery springs"
					width="800"
					height="450"
					loading="lazy"
				/>
				<p>
					It's hidden <strong>inside the battery compartment</strong> on the back. Take off the
					battery cover and plug a data-capable USB-C cable into the port at the pointed end. No
					batteries needed.
				</p>
			</div>
		</details>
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
		padding: 2rem 1.5rem 4rem;
		padding-top: max(2rem, var(--status-bar-clearance));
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

	.connect-row {
		display: flex;
		flex-wrap: wrap;
		justify-content: center;
		gap: 0.85rem;
	}

	.connect-btn {
		font-size: 0.95rem;
		padding: 0.75rem 1.5rem;
	}

	.port-hint {
		margin-top: -1.25rem;
		max-width: min(22rem, 92vw);
		text-align: center;
	}

	.port-hint summary {
		display: inline-block;
		cursor: pointer;
		list-style: none;
		font-size: 0.95rem;
		color: var(--muted);
		text-decoration: underline;
		text-decoration-color: rgba(233, 196, 106, 0.35);
		text-underline-offset: 3px;
		transition: color 150ms ease;
	}

	.port-hint summary::-webkit-details-marker {
		display: none;
	}

	.port-hint summary:hover,
	.port-hint summary:focus-visible,
	.port-hint[open] summary {
		color: var(--gold-bright);
	}

	.port-hint-body {
		margin-top: 0.85rem;
		padding: 0.75rem;
		background: rgba(20, 14, 6, 0.85);
		border: 1px solid rgba(233, 196, 106, 0.3);
		border-radius: 8px;
		box-shadow: 0 6px 20px rgba(0, 0, 0, 0.5);
	}

	.port-hint-body img {
		display: block;
		width: 100%;
		height: auto;
		border-radius: 4px;
	}

	.port-hint-body p {
		margin: 0.6rem 0.25rem 0.1rem;
		font-size: 0.92rem;
		line-height: 1.45;
		color: var(--parch);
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
