<script lang="ts">
	import { resolve } from '$app/paths';
	import { session } from '#lib/session.svelte.ts';

	let midiNote = $state(false);

	const hidTitle = $derived(
		session.hid === 'connected'
			? 'Ocarina connected'
			: session.hid === 'unsupported'
				? 'WebHID unsupported'
				: 'Connect ocarina'
	);

	const midiTitle = $derived(
		session.midi === 'ready'
			? 'MIDI ready'
			: session.midi === 'unsupported'
				? 'Web MIDI unsupported'
				: 'Enable MIDI'
	);

	async function handleMidiClick() {
		if (session.midi === 'ready') {
			midiNote = !midiNote;
			return;
		}
		await session.enableMidi();
		midiNote = session.midiOut.status !== 'ready';
	}
</script>

<div class="status-bar">
	<button
		type="button"
		class="icon-btn hid-{session.hid}"
		data-testid="hid-dot"
		data-status={session.hid}
		title={hidTitle}
		aria-label={hidTitle}
		onclick={() => session.connect()}
	>
		<!-- Mini Ocarina silhouette -->
		<svg width="24" height="20" viewBox="0 0 28 20" fill="none" aria-hidden="true">
			<path d="M7 13 L9 18.5 L12.5 18.5 L14 12.5Z" fill="currentColor" opacity="0.85" />
			<path
				d="M2 8.5 C2 3.5 9 2 15 2.5 C21 3 26 5 27 8 C26 10.5 21 13 15 14.5 C9 15.5 2 13.5 2 8.5Z"
				fill="currentColor"
			/>
		</svg>
	</button>

	<button
		type="button"
		class="icon-btn midi-{session.midi}"
		data-testid="midi-dot"
		data-status={session.midi}
		title={midiTitle}
		aria-label={midiTitle}
		onclick={handleMidiClick}
	>
		<!-- 5-pin DIN MIDI Port -->
		<svg width="22" height="22" viewBox="0 0 24 24" fill="none" aria-hidden="true">
			<circle cx="12" cy="12" r="9.5" stroke="currentColor" stroke-width="1.8" />
			<path d="M10.5 2.8 L10.5 4.6 L13.5 4.6 L13.5 2.8" stroke="currentColor" stroke-width="1.4" />
			<circle cx="6.8" cy="12.5" r="1.25" fill="currentColor" />
			<circle cx="8.4" cy="15.8" r="1.25" fill="currentColor" />
			<circle cx="12" cy="17" r="1.25" fill="currentColor" />
			<circle cx="15.6" cy="15.8" r="1.25" fill="currentColor" />
			<circle cx="17.2" cy="12.5" r="1.25" fill="currentColor" />
		</svg>
	</button>

	{#if midiNote}
		<div class="midi-popover" role="status">
			{#if session.midi === 'unsupported'}
				<span>Web MIDI unsupported in this browser</span>
			{:else if session.midi === 'ready'}
				<span>MIDI connected</span>
			{:else if session.midiOut.outputs().length === 0 && session.midiIn.inputs().length === 0}
				<span>No MIDI device found</span>
			{:else}
				<span>Select a MIDI device</span>
			{/if}
			<a href={resolve('/settings')} onclick={() => (midiNote = false)}>Settings</a>
		</div>
	{/if}
</div>

<style>
	.status-bar {
		position: fixed;
		top: 0.9rem;
		right: 1.15rem;
		display: flex;
		align-items: center;
		gap: 0.6rem;
		z-index: 20;
	}

	.icon-btn {
		display: inline-flex;
		align-items: center;
		justify-content: center;
		width: 2.35rem;
		height: 2.35rem;
		padding: 0;
		border-radius: 50%;
		border: 1.5px solid rgba(233, 196, 106, 0.32);
		background: rgba(13, 9, 4, 0.72);
		color: rgba(184, 154, 90, 0.55);
		cursor: pointer;
		transition:
			color 180ms ease,
			border-color 180ms ease,
			box-shadow 180ms ease,
			transform 150ms ease;
	}

	.icon-btn:hover {
		transform: scale(1.08);
		border-color: rgba(233, 196, 106, 0.7);
	}

	.hid-connected {
		color: #6ea0ff;
		border-color: #93b8ff;
		box-shadow: 0 0 12px rgba(91, 140, 255, 0.65);
	}

	.hid-disconnected {
		color: rgba(184, 154, 90, 0.5);
	}

	.hid-unsupported,
	.midi-unsupported {
		color: #f87171;
		border-color: rgba(229, 62, 62, 0.65);
	}

	.midi-ready {
		color: var(--gold-bright, #f3d27a);
		border-color: #fff3c4;
		box-shadow: 0 0 12px rgba(243, 210, 122, 0.65);
	}

	.midi-off {
		color: rgba(184, 154, 90, 0.5);
	}

	.midi-popover {
		position: absolute;
		top: calc(100% + 0.5rem);
		right: 0;
		display: flex;
		align-items: center;
		gap: 0.75rem;
		padding: 0.5rem 0.8rem;
		border-radius: 6px;
		background: rgba(18, 12, 5, 0.96);
		border: 1px solid rgba(233, 196, 106, 0.45);
		color: var(--parch);
		font-size: 0.85rem;
		white-space: nowrap;
		box-shadow: 0 8px 20px rgba(0, 0, 0, 0.55);
	}

	.midi-popover a {
		color: var(--gold-bright);
		font-family: var(--font-display), Georgia, serif;
		font-size: 0.75rem;
		letter-spacing: 0.06em;
		text-transform: uppercase;
		text-decoration: none;
	}
</style>
