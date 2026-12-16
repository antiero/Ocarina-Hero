<script lang="ts">
	import '../app.css';
	import { onMount } from 'svelte';
	import { createKeyboardController } from '#lib/engine/keyboard.ts';
	import { session } from '#lib/session.svelte.ts';
	import StatusBar from '#lib/ui/StatusBar.svelte';
	import TempleBackdrop from '#lib/ui/TempleBackdrop.svelte';
	import type { LayoutProps } from './$types';

	let { children }: LayoutProps = $props();

	onMount(() => {
		session.reconnect().catch(() => {});
		navigator.permissions
			?.query({ name: 'midi' as PermissionName })
			.then((res) => {
				if (res.state === 'granted') session.enableMidi().catch(() => {});
			})
			.catch(() => {});

		const keyboard = createKeyboardController((mask, play) => {
			session.setKeyboardInput(mask, play);
		});

		const unlock = () => {
			session.voice.resume().catch(() => {});
		};
		const onKeyDown = (e: KeyboardEvent) => {
			unlock();
			keyboard.handleKeyDown(e);
		};
		const onKeyUp = (e: KeyboardEvent) => {
			keyboard.handleKeyUp(e);
		};
		const onBlur = () => {
			keyboard.clear();
		};
		const onVisibilityChange = () => {
			if (document.hidden) keyboard.clear();
		};
		const onPageHide = () => {
			keyboard.clear();
			session.panic();
		};

		window.addEventListener('pointerdown', unlock, { passive: true });
		window.addEventListener('keydown', onKeyDown);
		window.addEventListener('keyup', onKeyUp);
		window.addEventListener('blur', onBlur);
		document.addEventListener('visibilitychange', onVisibilityChange);
		window.addEventListener('pagehide', onPageHide);

		return () => {
			keyboard.clear();
			window.removeEventListener('pointerdown', unlock);
			window.removeEventListener('keydown', onKeyDown);
			window.removeEventListener('keyup', onKeyUp);
			window.removeEventListener('blur', onBlur);
			document.removeEventListener('visibilitychange', onVisibilityChange);
			window.removeEventListener('pagehide', onPageHide);
		};
	});
</script>

<TempleBackdrop />
<StatusBar />
{@render children()}

<footer class="site-footer">
	<a
		class="gh-link"
		href="https://github.com/antiero/Ocarina-Hero"
		target="_blank"
		rel="noopener noreferrer"
		aria-label="Ocarina Hero on GitHub"
		title="GitHub"
	>
		<svg width="14" height="14" viewBox="0 0 16 16" fill="currentColor" aria-hidden="true">
			<path
				d="M8 0C3.58 0 0 3.58 0 8c0 3.54 2.29 6.53 5.47 7.59.4.07.55-.17.55-.38 0-.19-.01-.82-.01-1.49-2.01.37-2.53-.49-2.69-.94-.09-.23-.48-.94-.82-1.13-.28-.15-.68-.52-.01-.53.63-.01 1.08.58 1.23.82.72 1.21 1.87.87 2.33.66.07-.52.28-.87.51-1.07-1.78-.2-3.64-.89-3.64-3.95 0-.87.31-1.59.82-2.15-.08-.2-.36-1.02.08-2.12 0 0 .67-.21 2.2.82.64-.18 1.32-.27 2-.27.68 0 1.36.09 2 .27 1.53-1.04 2.2-.82 2.2-.82.44 1.1.16 1.92.08 2.12.51.56.82 1.27.82 2.15 0 3.07-1.87 3.75-3.65 3.95.29.25.54.73.54 1.48 0 1.07-.01 1.93-.01 2.2 0 .21.15.46.55.38A8.013 8.013 0 0016 8c0-4.42-3.58-8-8-8z"
			/>
		</svg>
	</a>
	<span>
		Unofficial passion project inspired by
		<a
			class="credit-link"
			href="https://www.nintendo.com/en-gb/Games/Nintendo-Switch-2-games/The-Legend-of-Zelda-Ocarina-of-Time-3115664.html"
			target="_blank"
			rel="noopener noreferrer">The Legend of Zelda: Ocarina of Time</a
		>
		and
		<a
			class="credit-link"
			href="https://horieurope.com/products/nsx-261"
			target="_blank"
			rel="noopener noreferrer">HORI's Electric Ocarina</a
		>
		· Not affiliated with Nintendo or HORI
	</span>
</footer>

<style>
	.site-footer {
		position: fixed;
		bottom: 0.6rem;
		left: 50%;
		transform: translateX(-50%);
		display: inline-flex;
		align-items: center;
		gap: 0.45rem;
		font-size: 0.78rem;
		letter-spacing: 0.03em;
		color: var(--muted);
		opacity: 0.55;
		white-space: nowrap;
		pointer-events: none;
		z-index: 15;
		transition: opacity 160ms ease;
	}

	.site-footer:hover {
		opacity: 0.9;
	}

	.gh-link {
		display: inline-flex;
		align-items: center;
		color: inherit;
		pointer-events: auto;
	}

	.gh-link:hover {
		color: var(--gold-bright);
	}

	.credit-link {
		color: inherit;
		text-decoration: underline;
		text-decoration-color: color-mix(in srgb, currentColor 40%, transparent);
		text-underline-offset: 2px;
		pointer-events: auto;
	}

	.credit-link:hover,
	.credit-link:focus-visible {
		color: var(--gold-bright);
	}

	/* Once the credit wraps it is too tall to float over the page, so it follows the content. */
	@media (max-width: 900px) {
		.site-footer {
			position: static;
			transform: none;
			display: flex;
			box-sizing: border-box;
			width: 92vw;
			margin: 0 auto;
			padding: 0.5rem 0 1rem;
			white-space: normal;
			text-align: center;
			justify-content: center;
		}
	}
</style>
