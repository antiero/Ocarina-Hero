<script lang="ts">
	let {
		label,
		value = $bindable(),
		min = 0,
		max = 1,
		step = 0.05,
		onchange
	}: {
		label: string;
		value: number;
		min?: number;
		max?: number;
		step?: number;
		onchange?: (v: number) => void;
	} = $props();

	function handleInput(e: Event) {
		const next = Number((e.currentTarget as HTMLInputElement).value);
		value = next;
		onchange?.(next);
	}
</script>

<label class="dial">
	<span class="label">{label}</span>
	<input type="range" {min} {max} {step} {value} oninput={handleInput} aria-label={label} />
</label>

<style>
	.dial {
		display: inline-flex;
		align-items: center;
		gap: 0.65rem;
		font-family: var(--font-display), Georgia, serif;
		font-size: 0.85rem;
		letter-spacing: 0.06em;
		color: var(--muted);
	}

	input[type='range'] {
		accent-color: var(--gold);
		cursor: pointer;
	}
</style>
