<script lang="ts">
	import { session } from '#lib/session.svelte.ts';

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
</script>

<div class="status-bar">
	<button
		type="button"
		class="dot hid-{session.hid}"
		data-testid="hid-dot"
		data-status={session.hid}
		title={hidTitle}
		aria-label={hidTitle}
		onclick={() => session.connect()}
	></button>
	<button
		type="button"
		class="dot midi-{session.midi}"
		data-testid="midi-dot"
		data-status={session.midi}
		title={midiTitle}
		aria-label={midiTitle}
		onclick={() => session.enableMidi()}
	></button>
</div>

<style>
	.status-bar {
		position: fixed;
		top: 1rem;
		right: 1.25rem;
		display: flex;
		gap: 0.65rem;
		z-index: 20;
	}

	.dot {
		width: 14px;
		height: 14px;
		padding: 0;
		border-radius: 50%;
		border: 1.5px solid rgba(233, 196, 106, 0.45);
		background: rgba(13, 9, 4, 0.7);
		cursor: pointer;
		transition:
			background-color 180ms ease,
			box-shadow 180ms ease,
			border-color 180ms ease,
			transform 150ms ease;
	}

	.dot:hover {
		transform: scale(1.15);
	}

	.hid-connected {
		background: #5b8cff;
		border-color: #c9d6ff;
		box-shadow: 0 0 10px rgba(91, 140, 255, 0.85);
	}

	.hid-disconnected {
		background: rgba(184, 154, 90, 0.25);
		border-color: rgba(233, 196, 106, 0.45);
	}

	.hid-unsupported,
	.midi-unsupported {
		background: rgba(229, 62, 62, 0.45);
		border-color: #e53e3e;
	}

	.midi-ready {
		background: var(--gold-bright, #f3d27a);
		border-color: #fff3c4;
		box-shadow: 0 0 10px rgba(243, 210, 122, 0.85);
	}

	.midi-off {
		background: rgba(184, 154, 90, 0.25);
		border-color: rgba(233, 196, 106, 0.45);
	}
</style>
