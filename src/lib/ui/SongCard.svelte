<script lang="ts">
	import { resolve } from '$app/paths';
	import { primaryFingering, type PadId } from '#lib/engine/fingering.ts';
	import { pitches, type Song } from '#lib/engine/songs.ts';
	import { session } from '#lib/session.svelte.ts';
	import Ocarina, { type PadState } from './Ocarina.svelte';

	let {
		song,
		isLearned = false
	}: {
		song: Song;
		isLearned?: boolean;
	} = $props();

	const motif = $derived(pitches(song).slice(0, 5));

	function statesFor(midi: number): Partial<Record<PadId, PadState>> {
		const f = primaryFingering(midi, session.settings.fingering);
		if (!f) return {};
		const out: Partial<Record<PadId, PadState>> = {};
		for (const p of f.pads) out[p] = 'cover';
		return out;
	}
</script>

<a
	class="card"
	class:learned={isLearned}
	data-learned={isLearned ? 'true' : undefined}
	href={resolve('/practice/[id]', { id: song.id })}
>
	<h2>{song.title}</h2>
	<div class="glyphs" aria-hidden="true">
		{#each motif as midi, i (i)}
			<Ocarina size={44} states={statesFor(midi)} />
		{/each}
	</div>
</a>

<style>
	.card {
		display: flex;
		flex-direction: column;
		justify-content: space-between;
		gap: 0.9rem;
		padding: 1.15rem 1.2rem;
		border-radius: 8px;
		text-decoration: none;
		background: linear-gradient(180deg, rgba(46, 33, 14, 0.85), rgba(18, 12, 5, 0.94));
		border: 1.5px solid rgba(233, 196, 106, 0.32);
		box-shadow:
			inset 0 1px 0 rgba(243, 210, 122, 0.12),
			0 6px 18px rgba(0, 0, 0, 0.45);
		transition:
			border-color 160ms ease,
			box-shadow 160ms ease,
			transform 160ms ease;
	}

	.card:hover {
		border-color: var(--gold);
		box-shadow: 0 0 20px rgba(233, 196, 106, 0.25);
		transform: translateY(-2px);
	}

	.card.learned {
		border-color: rgba(243, 210, 122, 0.72);
		box-shadow:
			inset 0 0 18px rgba(243, 210, 122, 0.12),
			0 0 18px rgba(243, 210, 122, 0.22);
	}

	h2 {
		margin: 0;
		font-size: 1.05rem;
		letter-spacing: 0.05em;
		color: var(--gold-bright);
	}

	.glyphs {
		display: flex;
		align-items: center;
		gap: 0.35rem;
	}
</style>
