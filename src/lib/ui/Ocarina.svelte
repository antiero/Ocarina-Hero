<script lang="ts">
	import type { PadId } from '#lib/engine/fingering.ts';

	export type PadState = 'cover' | 'ok' | 'need' | 'lift' | 'touch';

	let {
		size = 320,
		states = {},
		activePads,
		labels = 'finger',
		playing = false
	}: {
		size?: number;
		states?: Partial<Record<PadId, PadState>>;
		activePads?: ReadonlySet<PadId>;
		labels?: 'finger' | 'zelda';
		playing?: boolean;
	} = $props();

	const uid = $props.id();

	const PADS_GEOM: { id: PadId; cx: number; cy: number; r: number; finger: string; zelda: string }[] = [
		{ id: 'left_index', cx: 24, cy: 30, r: 7, finger: '2', zelda: 'Y' },
		{ id: 'left_middle', cx: 40, cy: 26, r: 7, finger: '3', zelda: 'X' },
		{ id: 'left_ring', cx: 56, cy: 22, r: 7, finger: '4', zelda: 'A' },
		{ id: 'left_pinky', cx: 69, cy: 15, r: 4.5, finger: '5', zelda: 'R' },
		{ id: 'small_left', cx: 42, cy: 40, r: 4.5, finger: '3', zelda: 'L' },
		{ id: 'right_index', cx: 80, cy: 44, r: 6.5, finger: '2', zelda: 'Y' },
		{ id: 'small_right', cx: 81, cy: 29, r: 4.5, finger: '2', zelda: 'L' },
		{ id: 'right_middle', cx: 92, cy: 38, r: 6, finger: '3', zelda: 'X' },
		{ id: 'right_ring', cx: 104, cy: 33, r: 6, finger: '4', zelda: 'A' },
		{ id: 'right_pinky', cx: 116, cy: 28, r: 6, finger: '5', zelda: 'R' },
		{ id: 'left_thumb', cx: 22, cy: 70, r: 6, finger: '1', zelda: '−' },
		{ id: 'right_thumb', cx: 64, cy: 70, r: 6, finger: '1', zelda: '+' }
	];
</script>

<svg
	width={size}
	viewBox="0 0 140 84"
	class="ocarina"
	role="img"
	aria-label="Ocarina fingering diagram"
>
	<defs>
		<linearGradient id="{uid}-body" x1="0" y1="0" x2="0" y2="1">
			<stop offset="0" stop-color="#5b8cff" />
			<stop offset="0.45" stop-color="#1f4fd1" />
			<stop offset="1" stop-color="#0f2b80" />
		</linearGradient>
		<linearGradient id="{uid}-mouth" x1="0" y1="0" x2="1" y2="0">
			<stop offset="0" stop-color="#9aa3ad" />
			<stop offset="0.5" stop-color="#e6e9ee" />
			<stop offset="1" stop-color="#8d96a1" />
		</linearGradient>
	</defs>

	<path
		d="M30 56 L38 80 L54 80 L60 54Z"
		fill="url(#{uid}-mouth)"
		stroke="#2a3340"
		stroke-width="1"
		class="mouthpiece"
		class:mouth-playing={playing}
	/>
	<path
		d="M8 34 C8 12 40 6 70 8 C100 10 128 18 134 30 C128 40 100 52 70 58 C40 62 8 56 8 34Z"
		fill="url(#{uid}-body)"
		stroke="#0b1d55"
		stroke-width="1"
	/>
	<path
		d="M18 22 C34 12 70 10 100 16"
		fill="none"
		stroke="#fff"
		stroke-opacity="0.35"
		stroke-width="3"
		stroke-linecap="round"
	/>

	{#each PADS_GEOM as pad (pad.id)}
		{@const state = states[pad.id]}
		{@const dimmed = activePads ? !activePads.has(pad.id) : false}
		<circle
			cx={pad.cx}
			cy={pad.cy}
			r={pad.r}
			class="pad {state ? `state-${state}` : 'state-open'}"
			class:dimmed
		/>
		{#if state === 'need' || state === 'lift'}
			<circle
				cx={pad.cx}
				cy={pad.cy}
				r={pad.r + 3.5}
				class="ring ring-{state}"
			/>
		{/if}
		{#if size >= 160 && !dimmed}
			<text
				x={pad.cx}
				y={pad.cy}
				text-anchor="middle"
				dominant-baseline="central"
				font-size={pad.r * 1.15}
				class="finger-num {state ? `num-${state}` : 'num-open'}"
			>
				{labels === 'zelda' ? pad.zelda : pad.finger}
			</text>
		{/if}
	{/each}
</svg>

<style>
	.ocarina {
		display: block;
		height: auto;
		max-width: 100%;
		filter: drop-shadow(0 12px 28px rgba(0, 0, 0, 0.6));
	}

	.mouthpiece {
		transition: filter 120ms ease, stroke 120ms ease;
	}

	.mouth-playing {
		stroke: var(--gold-bright, #f3d27a);
		filter: drop-shadow(0 0 8px rgba(243, 210, 122, 0.95));
	}

	.pad {
		transition:
			fill 120ms ease,
			stroke 120ms ease,
			filter 120ms ease,
			opacity 120ms ease,
			stroke-width 120ms ease;
	}

	.pad.dimmed {
		opacity: 0.18;
	}

	.state-open {
		fill: #0a1230;
		stroke: #c9d6ff;
		stroke-width: 1;
	}

	.state-cover {
		fill: #f3d27a;
		stroke: #fff3c4;
		stroke-width: 1.2;
		filter: drop-shadow(0 0 4px rgba(243, 210, 122, 0.7));
	}

	.state-ok {
		fill: var(--ok, #38a169);
		stroke: #9ae6b4;
		stroke-width: 1.4;
		filter: drop-shadow(0 0 6px rgba(56, 161, 105, 0.9));
	}

	.state-need {
		fill: rgba(245, 185, 66, 0.35);
		stroke: var(--need, #f5b942);
		stroke-width: 2.2;
		filter: drop-shadow(0 0 6px rgba(245, 185, 66, 0.85));
	}

	.state-lift {
		fill: rgba(229, 62, 62, 0.32);
		stroke: var(--lift, #e53e3e);
		stroke-width: 2.2;
		filter: drop-shadow(0 0 6px rgba(229, 62, 62, 0.85));
	}

	.finger-num {
		font-family: var(--font-display), Georgia, serif;
		font-weight: 800;
		pointer-events: none;
		user-select: none;
		transition: fill 120ms ease, opacity 120ms ease;
	}

	.num-open {
		fill: #c9d6ff;
		opacity: 0.65;
	}

	.num-cover,
	.num-touch {
		fill: #0a1230;
		opacity: 0.95;
	}

	.num-ok {
		fill: #ffffff;
		opacity: 1;
	}

	.num-need {
		fill: #fff3c4;
		opacity: 1;
	}

	.num-lift {
		fill: #ffe4e6;
		opacity: 1;
	}

	.state-touch {
		fill: #dbeafe;
		stroke: #ffffff;
		stroke-width: 1.4;
		filter: drop-shadow(0 0 6px rgba(191, 219, 254, 0.95));
	}

	.ring {
		fill: none;
		pointer-events: none;
	}

	.ring-need {
		stroke: var(--need, #f5b942);
		stroke-width: 1.4;
		animation: pulse-ring 1.2s ease-in-out infinite;
		transform-origin: center;
		transform-box: fill-box;
	}

	.ring-lift {
		stroke: var(--lift, #e53e3e);
		stroke-opacity: 0.6;
		stroke-width: 1.4;
	}

	@keyframes pulse-ring {
		0%,
		100% {
			opacity: 0.4;
			transform: scale(1);
		}
		50% {
			opacity: 0.95;
			transform: scale(1.12);
		}
	}
</style>
