<script lang="ts">
	import { resolve } from '$app/paths';
	import { onMount } from 'svelte';
	import { learned } from '#lib/engine/practice.ts';
	import { HORI_BOOK, validateSong, type Song } from '#lib/engine/songs.ts';
	import { KEYS, load } from '#lib/engine/store.ts';
	import SongCard from '#lib/ui/SongCard.svelte';

	let learnedSet = $state(new Set<string>());
	let mySongs = $state<Song[]>([]);

	onMount(() => {
		learnedSet = learned();
		const raw = load<unknown[]>(KEYS.mySongs, [], Array.isArray);
		const valid: Song[] = [];
		for (const item of raw) {
			const res = validateSong(item);
			if (typeof res !== 'string') valid.push(res);
		}
		mySongs = valid;
	});
</script>

<svelte:head><title>Songbook — Ocarina Hero</title></svelte:head>

<main class="songbook">
	<header class="head">
		<a class="back" href={resolve('/')} title="Home" aria-label="Home">←</a>
		<h1>Songbook</h1>
	</header>

	<section class="grid" aria-label="HORI Book">
		{#each HORI_BOOK as song (song.id)}
			<SongCard {song} isLearned={learnedSet.has(song.id)} />
		{/each}
	</section>

	<div class="divider" aria-hidden="true">✦</div>

	<section class="grid" aria-label="My Songs">
		{#each mySongs as song (song.id)}
			<SongCard {song} isLearned={learnedSet.has(song.id)} />
		{/each}
		<a class="add-card" href={resolve('/songs/new')} title="New song" aria-label="New song">+</a>
	</section>
</main>

<style>
	.songbook {
		min-height: 100vh;
		max-width: 68rem;
		margin: 0 auto;
		padding: 2rem 1.5rem 3.5rem;
		padding-top: max(2rem, var(--status-bar-clearance));
		box-sizing: border-box;
	}

	.head {
		display: flex;
		align-items: center;
		gap: 1rem;
		margin-bottom: 1.75rem;
	}

	h1 {
		margin: 0;
		font-size: clamp(1.6rem, 3.5vw, 2.4rem);
		letter-spacing: 0.1em;
		text-transform: uppercase;
		color: var(--gold-bright);
	}

	.back {
		display: inline-flex;
		align-items: center;
		justify-content: center;
		width: 2.6rem;
		height: 2.6rem;
		border-radius: 50%;
		text-decoration: none;
		font-size: 1.2rem;
		color: var(--gold-bright);
		background: rgba(36, 25, 10, 0.78);
		border: 1.5px solid rgba(233, 196, 106, 0.42);
	}

	.grid {
		display: grid;
		grid-template-columns: repeat(auto-fill, minmax(15.5rem, 1fr));
		gap: 1rem;
	}

	.divider {
		text-align: center;
		color: var(--gold-deep);
		font-size: 1.25rem;
		margin: 2rem 0 1.5rem;
	}

	.add-card {
		display: flex;
		align-items: center;
		justify-content: center;
		min-height: 6.5rem;
		border-radius: 8px;
		font-family: var(--font-display), Georgia, serif;
		font-size: 2.2rem;
		text-decoration: none;
		color: var(--gold);
		background: rgba(24, 17, 7, 0.55);
		border: 1.5px dashed rgba(233, 196, 106, 0.35);
		transition:
			border-color 160ms ease,
			box-shadow 160ms ease,
			transform 160ms ease;
	}

	.add-card:hover {
		border-color: var(--gold-bright);
		box-shadow: 0 0 18px rgba(233, 196, 106, 0.22);
		transform: translateY(-2px);
	}
</style>
