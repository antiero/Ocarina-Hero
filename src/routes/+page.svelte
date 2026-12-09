<svelte:head><title>Ocarina Hero</title></svelte:head>

<main>
	<h1>Ocarina Hero</h1>
</main>

<style>
	main {
		min-height: 100vh;
		display: grid;
		place-items: center;
	}
	h1 {
		font-size: clamp(2rem, 6vw, 4.5rem);
		margin: 0;
		color: var(--gold-bright);
		text-shadow: 0 2px 0 #000, 0 0 24px #e9c46a55;
	}
</style>
