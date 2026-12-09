<script lang="ts">
	import type { Song } from '#lib/engine/songs.ts';

	let {
		songs,
		currentId,
		onselect,
		onreorder,
		onconfigure
	}: {
		songs: Song[];
		currentId: string;
		onselect: (id: string) => void;
		onreorder: (ids: string[]) => void;
		onconfigure: (song: Song) => void;
	} = $props();

	let draggingId = $state<string | null>(null);

	function handleDrop(targetId: string) {
		if (!draggingId || draggingId === targetId) return;
		const ids = songs.map((s) => s.id);
		const from = ids.indexOf(draggingId);
		const to = ids.indexOf(targetId);
		if (from < 0 || to < 0) return;
		ids.splice(from, 1);
		ids.splice(to, 0, draggingId);
		draggingId = null;
		onreorder(ids);
	}
</script>

<aside class="setlist" data-setlist aria-label="Setlist">
	<ul>
		{#each songs as song, i (song.id)}
			<li
				class:active={song.id === currentId}
				draggable="true"
				ondragstart={() => (draggingId = song.id)}
				ondragover={(e) => e.preventDefault()}
				ondrop={() => handleDrop(song.id)}
			>
				<button type="button" class="song-btn" onclick={() => onselect(song.id)}>
					<span class="num">{i + 1}</span>
					<span class="title">{song.title}</span>
				</button>
				<button
					type="button"
					class="gear"
					title="Configure"
					aria-label={`Configure ${song.title}`}
					onclick={() => onconfigure(song)}
				>
					⚙
				</button>
			</li>
		{/each}
	</ul>
</aside>

<style>
	.setlist {
		width: 17rem;
		flex-shrink: 0;
		padding: 0.75rem;
		border-radius: 8px;
		background: rgba(18, 12, 5, 0.85);
		border: 1px solid rgba(233, 196, 106, 0.25);
		max-height: calc(100vh - 7rem);
		overflow-y: auto;
	}

	ul {
		list-style: none;
		margin: 0;
		padding: 0;
		display: flex;
		flex-direction: column;
		gap: 0.35rem;
	}

	li {
		display: flex;
		align-items: center;
		gap: 0.25rem;
		border-radius: 6px;
		border: 1px solid transparent;
		transition: border-color 140ms ease, background-color 140ms ease;
	}

	li.active {
		background: rgba(74, 54, 22, 0.65);
		border-color: rgba(243, 210, 122, 0.55);
	}

	.song-btn {
		flex: 1;
		display: flex;
		align-items: center;
		gap: 0.6rem;
		padding: 0.45rem 0.55rem;
		background: none;
		border: none;
		color: var(--parch);
		font-family: var(--font-body), Georgia, serif;
		font-size: 1rem;
		text-align: left;
		cursor: pointer;
	}

	li.active .song-btn {
		color: var(--gold-bright);
		font-weight: 700;
	}

	.num {
		font-family: var(--font-display), Georgia, serif;
		font-size: 0.75rem;
		color: var(--muted);
		min-width: 1.1rem;
	}

	.gear {
		padding: 0.35rem 0.45rem;
		background: none;
		border: none;
		color: var(--muted);
		cursor: pointer;
	}

	.gear:hover {
		color: var(--gold-bright);
	}

	@media (max-width: 700px) {
		.setlist {
			display: none;
		}
	}
</style>
