<script lang="ts">
	import { noteName } from '#lib/engine/fingering.ts';

	let {
		pitches,
		index
	}: {
		pitches: number[];
		index: number;
	} = $props();
</script>

<div class="lane" role="list" aria-label="Notes">
	{#each pitches as midi, i (i)}
		<span
			role="listitem"
			class="token"
			class:done={i < index}
			class:now={i === index}
		>
			{noteName(midi)}
		</span>
	{/each}
</div>

<style>
	.lane {
		display: flex;
		flex-wrap: wrap;
		justify-content: center;
		align-items: center;
		gap: 0.55rem;
		max-width: 44rem;
	}

	.token {
		display: inline-flex;
		align-items: center;
		justify-content: center;
		min-width: 2.3rem;
		height: 2.3rem;
		padding: 0 0.45rem;
		border-radius: 999px;
		font-family: var(--font-display), Georgia, serif;
		font-size: 0.85rem;
		font-weight: 600;
		color: var(--parch);
		background: rgba(36, 25, 10, 0.78);
		border: 1.5px solid rgba(233, 196, 106, 0.42);
		transition:
			transform 160ms ease,
			opacity 160ms ease,
			box-shadow 160ms ease,
			border-color 160ms ease;
	}

	.token.done {
		opacity: 0.35;
		border-color: rgba(233, 196, 106, 0.22);
	}

	.token.now {
		transform: scale(1.22);
		color: var(--bronze-0);
		background: linear-gradient(180deg, var(--gold-bright), var(--gold-deep));
		border-color: #fff3c4;
		box-shadow: 0 0 18px rgba(243, 210, 122, 0.75);
		z-index: 1;
	}
</style>
