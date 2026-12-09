<script lang="ts">
	let { title = null }: { title: string | null } = $props();
</script>

{#if title}
	<div class="flourish" role="status" aria-live="polite">
		<div class="ring"></div>
		<div class="label">{title}</div>
	</div>
{/if}

<style>
	.flourish {
		position: fixed;
		inset: 0;
		display: grid;
		place-items: center;
		pointer-events: none;
		z-index: 40;
		animation: fade 1500ms ease-out forwards;
	}

	.ring {
		position: absolute;
		width: 14rem;
		height: 14rem;
		border-radius: 50%;
		border: 2px solid var(--gold-bright, #f3d27a);
		box-shadow: 0 0 36px rgba(243, 210, 122, 0.75);
		animation: expand 1500ms ease-out forwards;
	}

	.label {
		font-family: var(--font-display), Georgia, serif;
		font-weight: 800;
		font-size: clamp(1.6rem, 4vw, 2.8rem);
		letter-spacing: 0.12em;
		text-transform: uppercase;
		color: var(--gold-bright, #f3d27a);
		text-shadow:
			0 2px 0 #000,
			0 0 28px rgba(243, 210, 122, 0.85);
	}

	@keyframes expand {
		0% {
			transform: scale(0.5);
			opacity: 0.95;
		}
		100% {
			transform: scale(1.7);
			opacity: 0;
		}
	}

	@keyframes fade {
		0% {
			opacity: 0;
		}
		18% {
			opacity: 1;
		}
		80% {
			opacity: 1;
		}
		100% {
			opacity: 0;
		}
	}
</style>
