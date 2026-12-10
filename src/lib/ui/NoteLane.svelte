<script lang="ts">
	import { noteName, zeldaButton } from '#lib/engine/fingering.ts';

	let {
		pitches,
		index,
		zeldaStaff = false
	}: {
		pitches: number[];
		index: number;
		zeldaStaff?: boolean;
	} = $props();

	const STAFF_ROWS: { midi: number; label: string; btn: string; cls: string }[] = [
		{ midi: 74, label: 'D5', btn: 'X', cls: 'btn-x' },
		{ midi: 71, label: 'B4', btn: 'Y', cls: 'btn-y' },
		{ midi: 69, label: 'A4', btn: 'A', cls: 'btn-a' },
		{ midi: 65, label: 'F4', btn: 'R', cls: 'btn-r' },
		{ midi: 62, label: 'D4', btn: 'L', cls: 'btn-l' }
	];

	const rowFor = (midi: number) => STAFF_ROWS.findIndex((r) => r.midi === midi);
	const canStaff = $derived(
		zeldaStaff && pitches.length > 0 && pitches.every((m) => zeldaButton(m) !== null)
	);
</script>

{#if canStaff}
	<div class="staff-wrap" role="list" aria-label="Notes">
		<div class="staff">
			{#each STAFF_ROWS as row, r (row.midi)}
				<div class="line" style:top="{12 + r * 22}px">
					<span class="pitch-tag">{row.label}</span>
				</div>
			{/each}

			<div class="notes-row">
				{#each pitches as midi, i (i)}
					{@const r = rowFor(midi)}
					{@const info = STAFF_ROWS[r]}
					<div class="col" role="listitem">
						<span
							class="staff-dot {info.cls}"
							class:done={i < index}
							class:now={i === index}
							style:top="{r * 22}px"
						>
							{info.btn}
						</span>
					</div>
				{/each}
			</div>
		</div>

		<div class="seq-strip" aria-hidden="true">
			{#each pitches as midi, i (i)}
				<span class="key-cap" class:done={i < index} class:now={i === index}>
					{zeldaButton(midi)}
				</span>
			{/each}
		</div>
	</div>
{:else}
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
{/if}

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

	.staff-wrap {
		display: flex;
		flex-direction: column;
		align-items: center;
		gap: 0.9rem;
		width: min(36rem, 92vw);
	}

	.staff {
		position: relative;
		width: 100%;
		height: 114px;
		padding: 0 2.4rem 0 1rem;
		box-sizing: border-box;
	}

	.line {
		position: absolute;
		left: 0;
		right: 0;
		height: 1.5px;
		background: rgba(233, 196, 106, 0.32);
	}

	.pitch-tag {
		position: absolute;
		right: 0;
		top: -0.6rem;
		font-family: var(--font-display), Georgia, serif;
		font-size: 0.72rem;
		color: var(--muted);
	}

	.notes-row {
		position: relative;
		display: flex;
		justify-content: space-around;
		height: 100%;
	}

	.col {
		position: relative;
		flex: 1;
		display: flex;
		justify-content: center;
	}

	.staff-dot {
		position: absolute;
		width: 24px;
		height: 24px;
		border-radius: 50%;
		display: grid;
		place-items: center;
		font-family: var(--font-display), Georgia, serif;
		font-size: 0.78rem;
		font-weight: 800;
		color: #fff;
		border: 1.5px solid rgba(255, 255, 255, 0.7);
		transition: transform 160ms ease, opacity 160ms ease, box-shadow 160ms ease;
	}

	.btn-x { background: #2b6cb0; }
	.btn-y { background: #d69e2e; color: #1a1205; }
	.btn-a { background: #2f855a; }
	.btn-r { background: #c53030; }
	.btn-l { background: #6b46c1; }

	.staff-dot.done {
		opacity: 0.3;
	}

	.staff-dot.now {
		transform: scale(1.3);
		border-color: #fff3c4;
		box-shadow: 0 0 16px rgba(243, 210, 122, 0.9);
		z-index: 2;
	}

	.seq-strip {
		display: flex;
		flex-wrap: wrap;
		justify-content: center;
		gap: 0.45rem;
	}

	.key-cap {
		min-width: 1.9rem;
		height: 1.9rem;
		padding: 0 0.35rem;
		border-radius: 5px;
		display: grid;
		place-items: center;
		font-family: var(--font-display), Georgia, serif;
		font-size: 0.8rem;
		font-weight: 700;
		color: var(--parch);
		background: rgba(36, 25, 10, 0.85);
		border: 1px solid rgba(233, 196, 106, 0.38);
	}

	.key-cap.done {
		opacity: 0.35;
	}

	.key-cap.now {
		color: var(--bronze-0);
		background: var(--gold-bright);
		border-color: #fff3c4;
	}
</style>
