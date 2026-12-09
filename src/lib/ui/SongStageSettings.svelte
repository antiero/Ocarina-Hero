<script lang="ts">
	import type { Song, StageSettings } from '#lib/engine/songs.ts';

	let {
		song,
		current,
		onsave,
		onclose
	}: {
		song: Song;
		current: StageSettings;
		onsave: (patch: Partial<StageSettings>) => void;
		onclose: () => void;
	} = $props();

	let channel = $state(1);
	let transpose = $state(0);
	let voice = $state(true);
	let program = $state('');
	let triggerNote = $state(60);
	let triggerMode = $state<'once' | 'every'>('once');

	$effect(() => {
		channel = current.channel;
		transpose = current.transpose;
		voice = current.voice;
		program = current.program === null ? '' : String(current.program);
		triggerNote = current.triggerNote;
		triggerMode = current.triggerMode;
	});

	function submit(e: Event) {
		e.preventDefault();
		const prog = program.trim() === '' ? null : Math.max(0, Math.min(127, Number(program) || 0));
		onsave({
			channel: Math.max(1, Math.min(16, channel)),
			transpose: Math.max(-24, Math.min(24, transpose)),
			voice,
			program: prog,
			triggerNote: Math.max(0, Math.min(127, triggerNote)),
			triggerMode
		});
		onclose();
	}
</script>

<div
	class="backdrop"
	role="presentation"
	onclick={(e) => {
		if (e.target === e.currentTarget) onclose();
	}}
>
	<form class="modal" onsubmit={submit} aria-label={song.title}>
		<h2>{song.title}</h2>

		<label class="row">
			<span>Channel</span>
			<input type="number" min="1" max="16" bind:value={channel} />
		</label>

		<label class="row">
			<span>Transpose</span>
			<input type="number" min="-24" max="24" bind:value={transpose} />
		</label>

		<label class="row">
			<span>Voice</span>
			<input type="checkbox" bind:checked={voice} />
		</label>

		<label class="row">
			<span>Program</span>
			<input type="number" min="0" max="127" placeholder="—" bind:value={program} />
		</label>

		<label class="row">
			<span>Trigger note</span>
			<input type="number" min="0" max="127" bind:value={triggerNote} />
		</label>

		<label class="row">
			<span>Trigger</span>
			<select bind:value={triggerMode}>
				<option value="once">Once</option>
				<option value="every">Every</option>
			</select>
		</label>

		<div class="actions">
			<button type="button" class="btn" onclick={onclose}>Cancel</button>
			<button type="submit" class="btn primary">Save</button>
		</div>
	</form>
</div>

<style>
	.backdrop {
		position: fixed;
		inset: 0;
		background: rgba(0, 0, 0, 0.72);
		display: grid;
		place-items: center;
		z-index: 50;
	}

	.modal {
		width: min(22rem, 92vw);
		padding: 1.35rem;
		border-radius: 8px;
		background: linear-gradient(180deg, rgba(42, 30, 12, 0.96), rgba(18, 12, 5, 0.98));
		border: 1.5px solid rgba(233, 196, 106, 0.5);
		display: flex;
		flex-direction: column;
		gap: 0.75rem;
	}

	h2 {
		margin: 0 0 0.25rem;
		font-size: 1.15rem;
		color: var(--gold-bright);
	}

	.row {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 0.75rem;
		color: var(--parch);
	}

	input[type='number'],
	select {
		width: 5.5rem;
		background: rgba(13, 9, 4, 0.9);
		color: var(--gold-bright);
		border: 1px solid rgba(233, 196, 106, 0.4);
		border-radius: 4px;
		padding: 0.3rem 0.45rem;
	}

	.actions {
		display: flex;
		justify-content: flex-end;
		gap: 0.6rem;
		margin-top: 0.4rem;
	}

	.btn {
		padding: 0.45rem 0.9rem;
		border-radius: 5px;
		font-family: var(--font-display), Georgia, serif;
		font-size: 0.82rem;
		color: var(--parch);
		background: rgba(36, 25, 10, 0.85);
		border: 1px solid rgba(233, 196, 106, 0.35);
		cursor: pointer;
	}

	.btn.primary {
		color: var(--gold-bright);
		border-color: var(--gold-bright);
	}
</style>
