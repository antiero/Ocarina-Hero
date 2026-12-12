<script lang="ts">
	import { session } from '#lib/session.svelte.ts';
</script>

<div class="mode-pills" role="group" aria-label="Play options">
	<button
		type="button"
		class="pill"
		class:active={session.settings.tapToPlay}
		title="Tap to play without PLAY button"
		aria-pressed={session.settings.tapToPlay}
		onclick={() => session.update({ tapToPlay: !session.settings.tapToPlay })}
	>
		Tap
	</button>
	<button
		type="button"
		class="pill"
		class:active={session.settings.fingering === 'zelda'}
		title="Switch 2 Zelda 5-button mode"
		aria-pressed={session.settings.fingering === 'zelda'}
		onclick={() => session.update({ fingering: 'zelda' })}
	>
		Zelda 5
	</button>
	<button
		type="button"
		class="pill"
		class:active={session.settings.fingering === 'hori'}
		title="Traditional 12-hole ocarina fingering"
		aria-pressed={session.settings.fingering === 'hori'}
		onclick={() => session.update({ fingering: 'hori' })}
	>
		12-Hole
	</button>
	<button
		type="button"
		class="pill"
		class:active={session.showKeys}
		title="Show QWERTY keyboard layout on pads (A S D F / J K L ;)"
		aria-pressed={session.showKeys}
		onclick={() => session.toggleKeys()}
	>
		Keys
	</button>
</div>

<style>
	.mode-pills {
		display: flex;
		gap: 0.6rem;
		flex-wrap: wrap;
		justify-content: center;
	}

	.pill {
		padding: 0.42rem 0.9rem;
		border-radius: 999px;
		font-family: var(--font-display), Georgia, serif;
		font-size: 0.8rem;
		letter-spacing: 0.08em;
		text-transform: uppercase;
		color: var(--muted);
		background: rgba(36, 25, 10, 0.78);
		border: 1.5px solid rgba(233, 196, 106, 0.28);
		cursor: pointer;
		transition:
			border-color 150ms ease,
			box-shadow 150ms ease,
			color 150ms ease;
	}

	.pill.active {
		color: var(--gold-bright);
		border-color: var(--gold-bright);
		box-shadow: 0 0 14px rgba(243, 210, 122, 0.4);
	}

	@media (pointer: coarse) {
		.pill {
			min-height: 44px;
			padding: 0.55rem 1.05rem;
		}
	}
</style>
