<script lang="ts">
	let { active = false }: { active?: boolean } = $props();

	const DOTS = [
		{ x: '15%', y: '20%', d: '0ms' },
		{ x: '84%', y: '18%', d: '90ms' },
		{ x: '26%', y: '80%', d: '160ms' },
		{ x: '78%', y: '78%', d: '60ms' },
		{ x: '50%', y: '8%', d: '120ms' },
		{ x: '92%', y: '48%', d: '190ms' },
		{ x: '8%', y: '52%', d: '140ms' },
		{ x: '52%', y: '90%', d: '40ms' }
	];
</script>

{#if active}
	<div class="sparkle" aria-hidden="true">
		{#each DOTS as dot, i (i)}
			<span class="star" style:left={dot.x} style:top={dot.y} style:animation-delay={dot.d}>✦</span>
		{/each}
	</div>
{/if}

<style>
	.sparkle {
		position: absolute;
		inset: -16px;
		pointer-events: none;
	}

	.star {
		position: absolute;
		color: var(--gold-bright, #f3d27a);
		font-size: 1.25rem;
		text-shadow: 0 0 12px rgba(243, 210, 122, 0.9);
		animation: burst 900ms ease-out forwards;
	}

	@keyframes burst {
		0% {
			opacity: 0;
			transform: scale(0.4) translateY(6px);
		}
		35% {
			opacity: 1;
			transform: scale(1.25) translateY(-4px);
		}
		100% {
			opacity: 0;
			transform: scale(0.8) translateY(-16px);
		}
	}
</style>
