<script lang="ts">
	import '../app.css';
	import { onMount } from 'svelte';
	import { session } from '#lib/session.svelte.ts';
	import StatusBar from '#lib/ui/StatusBar.svelte';
	import TempleBackdrop from '#lib/ui/TempleBackdrop.svelte';
	import type { LayoutProps } from './$types';

	let { children }: LayoutProps = $props();

	onMount(() => {
		session.reconnect().catch(() => {});

		const unlock = () => {
			session.voice.resume().catch(() => {});
		};
		const onPageHide = () => {
			session.panic();
		};

		window.addEventListener('pointerdown', unlock, { passive: true });
		window.addEventListener('keydown', unlock, { passive: true });
		window.addEventListener('pagehide', onPageHide);

		return () => {
			window.removeEventListener('pointerdown', unlock);
			window.removeEventListener('keydown', unlock);
			window.removeEventListener('pagehide', onPageHide);
		};
	});
</script>

<TempleBackdrop />
<StatusBar />
{@render children()}
