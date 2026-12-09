<script lang="ts">
	import '../app.css';
	import TempleBackdrop from '#lib/ui/TempleBackdrop.svelte';
	import type { LayoutProps } from './$types';

	let { children }: LayoutProps = $props();
</script>

<TempleBackdrop />
{@render children()}
