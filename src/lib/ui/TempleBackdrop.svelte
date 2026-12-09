<div class="backdrop" aria-hidden="true">
	<svg preserveAspectRatio="xMidYMid slice" viewBox="0 0 800 340">
		<g fill="none" stroke="#e9c46a" stroke-width="1.5">
			<circle cx="610" cy="150" r="70" />
			<circle cx="610" cy="150" r="110" />
			<circle cx="610" cy="150" r="150" />
			<circle cx="610" cy="150" r="190" />
			<path d="M610 -40 L610 340 M420 150 L800 150 M475 15 L745 285 M745 15 L475 285" />
			<path d="M60 300 l30 -30 l30 30 l30 -30 l30 30 l30 -30 l30 30 l30 -30 l30 30" />
			<path d="M60 316 l30 -30 l30 30 l30 -30 l30 30 l30 -30 l30 30 l30 -30 l30 30" />
		</g>
	</svg>
</div>

<style>
	.backdrop {
		position: fixed;
		inset: 0;
		z-index: -1;
		pointer-events: none;
		background: radial-gradient(
			ellipse at 60% 40%,
			var(--bronze-2) 0%,
			var(--bronze-1) 55%,
			var(--bronze-0) 100%
		);
	}
	svg {
		width: 100%;
		height: 100%;
		opacity: 0.12;
	}
</style>
