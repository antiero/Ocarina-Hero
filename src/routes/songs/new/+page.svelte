<script lang="ts">
	import { goto } from '$app/navigation';
	import { resolve } from '$app/paths';
	import { onDestroy } from 'svelte';
	import { noteName } from '#lib/engine/fingering.ts';
	import { parseNoteText, quantize, type RecordedEvent } from '#lib/engine/record.ts';
	import { REST, validateSong, type Song, type SongNote } from '#lib/engine/songs.ts';
	import { KEYS, load, save } from '#lib/engine/store.ts';
	import { session } from '#lib/session.svelte.ts';
	import Dial from '#lib/ui/Dial.svelte';

	let title = $state('My Song');
	let bpm = $state(120);
	let recording = $state(false);
	let notes = $state<SongNote[]>([]);
	let textMode = $state(false);
	let noteText = $state('');
	let error = $state<string | null>(null);

	let activeEvent: { midi: number; on: number } | null = null;
	let events: RecordedEvent[] = [];

	const offNote = session.onNote((e) => {
		if (!recording) return;
		if (e.type === 'on') {
			if (activeEvent) {
				events.push({ midi: activeEvent.midi, on: activeEvent.on, off: e.t });
			}
			activeEvent = { midi: e.fingering.midi, on: e.t };
		} else if (e.type === 'off' && activeEvent) {
			events.push({ midi: activeEvent.midi, on: activeEvent.on, off: e.t });
			activeEvent = null;
			notes = quantize(events, bpm, 0.5);
		}
	});

	onDestroy(() => offNote());

	function toggleRecord() {
		if (!recording) {
			events = [];
			activeEvent = null;
			notes = [];
			error = null;
			recording = true;
		} else {
			if (activeEvent) {
				events.push({ midi: activeEvent.midi, on: activeEvent.on, off: performance.now() });
				activeEvent = null;
			}
			recording = false;
			notes = quantize(events, bpm, 0.5);
		}
	}

	function cycleBeats(i: number) {
		const order = [0.5, 1, 2];
		const cur = notes[i].beats;
		const next = order[(order.indexOf(cur) + 1) % order.length];
		notes = notes.map((n, idx) => (idx === i ? { ...n, beats: next } : n));
	}

	function removeNote(i: number) {
		notes = notes.filter((_, idx) => idx !== i);
	}

	function applyText() {
		error = null;
		const res = parseNoteText(noteText);
		if (typeof res === 'string') {
			error = res;
			return;
		}
		notes = res;
		textMode = false;
	}

	function saveSong(e: Event) {
		e.preventDefault();
		error = null;
		if (textMode && noteText.trim()) {
			const res = parseNoteText(noteText);
			if (typeof res === 'string') {
				error = res;
				return;
			}
			notes = res;
		}

		const slug =
			title
				.toLowerCase()
				.replace(/[^a-z0-9]+/g, '-')
				.replace(/^-|-$/g, '') || 'song';
		const candidate: Song = {
			id: `${slug}-${Date.now().toString(36)}`,
			title: title.trim() || 'Untitled',
			source: 'mine',
			timeSignature: [4, 4],
			bpm,
			notes
		};
		const check = validateSong(candidate);
		if (typeof check === 'string') {
			error = check;
			return;
		}
		const existing = load<unknown[]>(KEYS.mySongs, [], Array.isArray);
		save(KEYS.mySongs, [...existing, check]);
		goto(resolve('/songbook'));
	}
</script>

<svelte:head><title>New Song — Ocarina Hero</title></svelte:head>

<main class="editor">
	<header class="head">
		<a class="back" href={resolve('/songbook')} title="Songbook" aria-label="Songbook">←</a>
		<h1>New Song</h1>
	</header>

	<form class="panel" onsubmit={saveSong}>
		<label class="field">
			<span>Title</span>
			<input type="text" aria-label="Title" bind:value={title} />
		</label>

		<div class="controls">
			<button
				type="button"
				class="rec-btn"
				class:recording
				aria-label={recording ? 'Stop' : 'Record'}
				onclick={toggleRecord}
			>
				{recording ? '■' : '●'}
			</button>

			<Dial label="BPM" bind:value={bpm} min={60} max={180} step={5} />

			<button type="button" class="pill" onclick={() => (textMode = !textMode)}>
				{textMode ? 'Tokens' : 'Text'}
			</button>
		</div>

		{#if textMode}
			<div class="text-entry">
				<input
					type="text"
					aria-label="Notes"
					placeholder="D F D5"
					bind:value={noteText}
				/>
				<button type="button" class="pill" onclick={applyText}>Apply</button>
			</div>
		{:else}
			<div class="tokens" aria-label="Notes">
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
		{/if}

		{#if error}
			<p class="err" role="alert">{error}</p>
		{/if}

		<div class="actions">
			<button type="submit" class="save-btn">Save</button>
		</div>
	</form>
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

	.field,
	.text-entry {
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
		font-family: inherit;
		font-size: 1.05rem;
	}

	.controls {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 1rem;
	}

	.rec-btn {
		width: 3.5rem;
		height: 3.5rem;
		border-radius: 50%;
		font-size: 1.4rem;
		color: var(--gold-bright);
		background: rgba(74, 54, 22, 0.8);
		border: 2px solid var(--gold);
		cursor: pointer;
	}

	.rec-btn.recording {
		color: #feb2b2;
		border-color: var(--lift, #e53e3e);
		box-shadow: 0 0 18px rgba(229, 62, 62, 0.6);
	}

	.pill,
	.save-btn {
		padding: 0.5rem 1.1rem;
		border-radius: 5px;
		font-family: var(--font-display), Georgia, serif;
		font-size: 0.85rem;
		color: var(--gold-bright);
		background: rgba(74, 54, 22, 0.72);
		border: 1px solid rgba(233, 196, 106, 0.45);
		cursor: pointer;
	}

	.tokens {
		display: flex;
		flex-wrap: wrap;
		gap: 0.5rem;
		min-height: 2.5rem;
	}

	.tok {
		display: inline-flex;
		align-items: center;
		border-radius: 999px;
		background: rgba(24, 17, 7, 0.9);
		border: 1px solid rgba(233, 196, 106, 0.4);
		overflow: hidden;
	}

	.tok-btn,
	.del {
		background: none;
		border: none;
		color: var(--parch);
		padding: 0.3rem 0.55rem;
		cursor: pointer;
	}

	.del {
		color: var(--muted);
		border-left: 1px solid rgba(233, 196, 106, 0.2);
	}

	.actions {
		display: flex;
		justify-content: flex-end;
	}

	.err {
		margin: 0;
		color: #feb2b2;
	}
</style>
