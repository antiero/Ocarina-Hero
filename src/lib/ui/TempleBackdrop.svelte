<script lang="ts">
	import { page } from '$app/state';
	import { session } from '#lib/session.svelte.ts';

	const showStaff = $derived(
		!page.url.pathname.includes('/practice/') &&
			!page.url.pathname.includes('/stage') &&
			!page.url.pathname.includes('/xr')
	);
</script>

<div class="backdrop" class:active={Boolean(session.sounding)} aria-hidden="true">
	<svg class="staff-svg" preserveAspectRatio="xMidYMid slice" viewBox="0 0 800 450">
		{#if showStaff}
			<g fill="none" stroke="#e9c46a">
				<path d="M-20 310 Q 260 220, 480 260 T 830 160" stroke-width="1.2" />
				<path d="M-20 326 Q 260 236, 480 276 T 830 176" stroke-width="1.2" />
				<path d="M-20 342 Q 260 252, 480 292 T 830 192" stroke-width="1.2" />
				<path d="M-20 358 Q 260 268, 480 308 T 830 208" stroke-width="1.2" />
				<path d="M-20 374 Q 260 284, 480 324 T 830 224" stroke-width="1.2" />
				<polygon points="160,282 169,291 160,300 151,291" fill="#e9c46a" fill-opacity="0.45" />
				<polygon points="245,250 254,259 245,268 236,259" fill="#e9c46a" fill-opacity="0.45" />
				<polygon points="620,235 629,244 620,253 611,244" fill="#e9c46a" fill-opacity="0.45" />
			</g>
		{/if}
		<g class="motes" fill="#f3d27a">
			<circle class="mote m1" cx="140" cy="110" r="2.8" />
			<circle class="mote m2" cx="215" cy="84" r="1.8" />
			<circle class="mote m3" cx="640" cy="98" r="3.2" />
			<circle class="mote m4" cx="695" cy="142" r="2" />
			<circle class="mote m5" cx="540" cy="68" r="2.4" />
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
			ellipse at 55% 45%,
			var(--bronze-2) 0%,
			var(--bronze-1) 55%,
			var(--bronze-0) 100%
		);
	}

	.staff-svg {
		position: absolute;
		inset: 0;
		width: 100%;
		height: 100%;
		opacity: 0.14;
		transition: opacity 220ms ease;
	}

	.backdrop.active .staff-svg {
		opacity: 0.24;
	}

	.mote {
		opacity: 0.7;
		animation: drift 9s ease-in-out infinite;
	}

	.m2 { animation-delay: -2.2s; animation-duration: 11s; }
	.m3 { animation-delay: -4.5s; animation-duration: 10s; }
	.m4 { animation-delay: -6.1s; animation-duration: 12s; }
	.m5 { animation-delay: -1.4s; animation-duration: 8.5s; }

	@keyframes drift {
		0%,
		100% {
			transform: translateY(0);
			opacity: 0.45;
		}
		50% {
			transform: translateY(-10px);
			opacity: 0.85;
		}
	}
</style>
