<script lang="ts">
	import { goto } from '$app/navigation';
	import { resolve } from '$app/paths';
	import { noteName } from '#lib/engine/fingering.ts';
	import { parseNoteText } from '#lib/engine/record.ts';
	import { REST, validateSong, type Song, type SongNote } from '#lib/engine/songs.ts';
	import { KEYS, load as loadStore, save } from '#lib/engine/store.ts';
	import type { PageData } from './$types';

	let { data }: { data: PageData } = $props();

	let title = $state('');
	let bpm = $state(90);
	let notes = $state<SongNote[]>([]);
	let textMode = $state(false);
	let noteText = $state('');
	let error = $state<string | null>(null);

	$effect(() => {
		if (data.song) {
			title = data.song.title;
			bpm = data.song.bpm;
			notes = [...data.song.notes];
		}
	});

	function cycleBeats(i: number) {
		const order = [0.5, 1, 2];
		const next = order[(order.indexOf(notes[i].beats) + 1) % order.length];
		notes = notes.map((n, idx) => (idx === i ? { ...n, beats: next } : n));
	}

	function removeNote(i: number) {
		notes = notes.filter((_, idx) => idx !== i);
	}

	function saveEdit(e: Event) {
		e.preventDefault();
		if (!data.song) return;
		error = null;
		if (textMode && noteText.trim()) {
			const res = parseNoteText(noteText);
			if (typeof res === 'string') {
				error = res;
				return;
			}
			notes = res;
		}
		const updated: Song = { ...data.song, title: title.trim() || 'Untitled', bpm, notes };
		const check = validateSong(updated);
		if (typeof check === 'string') {
			error = check;
			return;
		}
		const raw = loadStore<Song[]>(KEYS.mySongs, [], Array.isArray);
		save(
			KEYS.mySongs,
			raw.map((s) => (s.id === check.id ? check : s))
		);
		goto(resolve('/songbook'));
	}
</script>

<svelte:head><title>Edit Song — Ocarina Hero</title></svelte:head>

<main class="editor">
	<header class="head">
		<a class="back" href={resolve('/songbook')} title="Songbook" aria-label="Songbook">←</a>
		<h1>Edit Song</h1>
	</header>

	{#if data.song}
		<form class="panel" onsubmit={saveEdit}>
			<label class="field">
				<span>Title</span>
				<input type="text" aria-label="Title" bind:value={title} />
			</label>

			<div class="tokens">
				{#each notes as n, i (i)}
					<div class="tok">
						<button type="button" class="tok-btn" onclick={() => cycleBeats(i)}>
							{n.midi === REST ? '—' : noteName(n.midi)} · {n.beats}
						</button>
						<button type="button" class="del" aria-label="Delete" onclick={() => removeNote(i)}>
							×
						</button>
					</div>
				{/each}
			</div>

			{#if error}
				<p class="err" role="alert">{error}</p>
			{/if}

			<div class="actions">
				<button type="submit" class="save-btn">Save</button>
			</div>
		</form>
	{/if}
</main>

<style>
	.editor {
		min-height: 100vh;
		max-width: 44rem;
		margin: 0 auto;
		padding: 2rem 1.5rem;
		padding-top: max(2rem, var(--status-bar-clearance));
		box-sizing: border-box;
	}
	.head {
		display: flex;
		align-items: center;
		gap: 1rem;
		margin-bottom: 1.5rem;
	}
	h1 {
		margin: 0;
		font-size: 1.8rem;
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
		color: var(--gold-bright);
		background: rgba(36, 25, 10, 0.78);
		border: 1.5px solid rgba(233, 196, 106, 0.42);
	}
	.panel {
		padding: 1.5rem;
		border-radius: 8px;
		background: linear-gradient(180deg, rgba(42, 30, 12, 0.85), rgba(18, 12, 5, 0.94));
		border: 1.5px solid rgba(233, 196, 106, 0.35);
		display: flex;
		flex-direction: column;
		gap: 1.25rem;
	}
	.field {
		display: flex;
		align-items: center;
		gap: 0.75rem;
	}
	input[type='text'] {
		flex: 1;
		padding: 0.5rem 0.75rem;
		border-radius: 5px;
		background: rgba(13, 9, 4, 0.85);
		color: var(--gold-bright);
		border: 1px solid rgba(233, 196, 106, 0.4);
	}
	.tokens {
		display: flex;
		flex-wrap: wrap;
		gap: 0.5rem;
	}
	.tok {
		display: inline-flex;
		align-items: center;
		border-radius: 999px;
		background: rgba(24, 17, 7, 0.9);
		border: 1px solid rgba(233, 196, 106, 0.4);
	}
	.tok-btn,
	.del {
		background: none;
		border: none;
		color: var(--parch);
		padding: 0.3rem 0.55rem;
		cursor: pointer;
	}
	.actions {
		display: flex;
		justify-content: flex-end;
	}
	.save-btn {
		padding: 0.5rem 1.1rem;
		border-radius: 5px;
		font-family: var(--font-display), Georgia, serif;
		color: var(--gold-bright);
		background: rgba(74, 54, 22, 0.72);
		border: 1px solid rgba(233, 196, 106, 0.45);
		cursor: pointer;
	}
	.err {
		margin: 0;
		color: #feb2b2;
	}
</style>
