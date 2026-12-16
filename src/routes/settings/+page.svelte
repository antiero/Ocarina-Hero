<script lang="ts">
	import { resolve } from '$app/paths';
	import { onMount } from 'svelte';
	import { PAD_BITS, PADS, type FingeringMode, type PadId } from '#lib/engine/fingering.ts';
	import { exportAll, importAll } from '#lib/engine/store.ts';
	import { type VoiceId } from '#lib/engine/voice.ts';
	import { session } from '#lib/session.svelte.ts';
	import SynthTrial from "#lib/ui/SynthTrial.svelte";
	import Dial from '#lib/ui/Dial.svelte';
	import Ocarina, { type PadState } from '#lib/ui/Ocarina.svelte';

	let outputs = $state<{ id: string; name: string }[]>([]);
	let selectedOutput = $state<string>('');
	let inputs = $state<{ id: string; name: string }[]>([]);
	let selectedInput = $state<string>('all');
	let importError = $state<string | null>(null);
	let fileInput: HTMLInputElement | undefined;

	function refreshPorts() {
		outputs = session.midiOut.outputs();
		if (outputs.length > 0 && !selectedOutput) {
			selectedOutput = outputs[0].id;
		}
		inputs = session.midiIn.inputs();
		selectedInput = session.midiIn.selected ?? '';
	}

	onMount(() => {
		session.enableMidi().then(refreshPorts).catch(() => {});
		const offOut = session.midiOut.onChange(refreshPorts);
		const offIn = session.midiIn.onChange(refreshPorts);
		return () => {
			offOut();
			offIn();
		};
	});

	const padStates = $derived.by(() => {
		const map: Partial<Record<PadId, PadState>> = {};
		for (const pad of PADS) {
			if ((session.mask & (1 << PAD_BITS[pad])) !== 0) {
				map[pad] = 'touch';
			}
		}
		return map;
	});

	function onSelectOutput(e: Event) {
		const id = (e.currentTarget as HTMLSelectElement).value;
		selectedOutput = id;
		session.midiOut.select(id || null);
	}

	function onSelectInput(e: Event) {
		const id = (e.currentTarget as HTMLSelectElement).value;
		selectedInput = id;
		session.midiIn.select(id || null);
	}

	function downloadExport() {
		const json = exportAll();
		const blob = new Blob([json], { type: 'application/json' });
		const url = URL.createObjectURL(blob);
		const a = document.createElement('a');
		a.href = url;
		a.download = 'ocarina-hero-backup.json';
		a.click();
		URL.revokeObjectURL(url);
	}

	async function onImportFile(e: Event) {
		importError = null;
		const file = (e.currentTarget as HTMLInputElement).files?.[0];
		if (!file) return;
		const text = await file.text();
		const res = importAll(text);
		if (typeof res === 'string') importError = res;
	}
</script>

<svelte:head><title>Settings — Ocarina Hero</title></svelte:head>

<main class="settings">
	<header class="head">
		<a class="back" href={resolve('/')} title="Home" aria-label="Home">←</a>
		<h1>Settings</h1>
	</header>

	<div class="panels">
		<section class="panel">
			<h2>MIDI</h2>
			<label class="row">
				<span>Input</span>
				<select aria-label="MIDI Input" value={selectedInput} onchange={onSelectInput}>
					<option value="all">All inputs</option>
					<option value="">None</option>
					{#each inputs as inp (inp.id)}
						<option value={inp.id}>{inp.name}</option>
					{/each}
				</select>
			</label>
			<label class="row">
				<span>Output</span>
				<select aria-label="MIDI Output" value={selectedOutput} onchange={onSelectOutput}>
					<option value="">None</option>
					{#each outputs as out (out.id)}
						<option value={out.id}>{out.name}</option>
					{/each}
				</select>
			</label>
			{#if outputs.length === 0 && inputs.length === 0}
				<p class="tip">
					Connect a MIDI device or enable a virtual bus (IAC Driver on macOS, loopMIDI on Windows).
				</p>
			{/if}
			<label class="row">
				<span>Channel</span>
				<input
					type="number"
					aria-label="MIDI Channel"
					min="1"
					max="16"
					value={session.settings.channel}
					onchange={(e) =>
						session.update({
							channel: Math.max(1, Math.min(16, Number(e.currentTarget.value) || 1))
						})}
				/>
			</label>
			<label class="row">
				<span>Trigger channel</span>
				<input
					type="number"
					aria-label="Trigger Channel"
					min="1"
					max="16"
					value={session.settings.triggerChannel}
					onchange={(e) =>
						session.update({
							triggerChannel: Math.max(1, Math.min(16, Number(e.currentTarget.value) || 16))
						})}
				/>
			</label>
			<p class="tip">
				<a class="mac-download" href="https://github.com/antiero/Ocarina-Hero/releases/tag/mac-v0.3.1"
					target="_blank" rel="noopener noreferrer">Download Ocarina Hero 0.3.1 for Mac ↗</a><br />
				Optional firmware for NSX-261 · Apple silicon · macOS 14+
			</p>
		</section>

		<section class="panel">
			<h2>Ocarina synth</h2>
			<SynthTrial />
		</section>

		<section class="panel">
			<h2>Sound</h2>
			<label class="row">
				<span>Voice</span>
				<select
					aria-label="Voice"
					value={session.settings.voice}
					onchange={(e) => session.update({ voice: e.currentTarget.value as VoiceId })}
				>
					<option value="sample">Sample</option>
					<option value="warm">Warm</option>
					<option value="glassy">Glassy</option>
					<option value="bass">Bass</option>
				</select>
			</label>
			<label class="row">
				<span>Built-in</span>
				<input
					type="checkbox"
					aria-label="Built-in voice"
					checked={session.settings.voiceOn}
					onchange={(e) => session.update({ voiceOn: e.currentTarget.checked })}
				/>
			</label>
			<div class="row">
				<Dial
					label="Volume"
					value={session.settings.volume}
					min={0}
					max={1}
					step={0.05}
					onchange={(v) => session.update({ volume: v })}
				/>
			</div>
		</section>

		<section class="panel">
			<h2>Feel</h2>
			<label class="row">
				<span>Octave</span>
				<select
					aria-label="Octave"
					value={session.settings.octave}
					onchange={(e) =>
						session.update({ octave: Number(e.currentTarget.value) as -1 | 0 | 1 | 2 })}
				>
					<option value={-1}>-1</option>
					<option value={0}>0</option>
					<option value={1}>+1</option>
					<option value={2}>+2</option>
				</select>
			</label>
			<label class="row">
				<span>Settle ms</span>
				<input
					type="number"
					aria-label="Settle ms"
					min="0"
					max="80"
					value={session.settings.settleMs}
					onchange={(e) =>
						session.update({
							settleMs: Math.max(0, Math.min(80, Number(e.currentTarget.value) || 0))
						})}
				/>
			</label>
			<label class="row">
				<span>Legato</span>
				<input
					type="checkbox"
					aria-label="Legato"
					checked={session.settings.legato}
					onchange={(e) => session.update({ legato: e.currentTarget.checked })}
				/>
			</label>
			<label class="row">
				<span>Tap to play</span>
				<input
					type="checkbox"
					aria-label="Tap to play"
					checked={session.settings.tapToPlay}
					onchange={(e) => session.update({ tapToPlay: e.currentTarget.checked })}
				/>
			</label>
			<label class="row">
				<span>Fingering</span>
				<select
					aria-label="Fingering"
					value={session.settings.fingering}
					onchange={(e) =>
						session.update({ fingering: e.currentTarget.value as FingeringMode })}
				>
					<option value="zelda">Zelda 5</option>
					<option value="hori">12-Hole (Ocarina)</option>
				</select>
			</label>
			<label class="row">
				<span>Velocity</span>
				<input
					type="number"
					aria-label="Velocity"
					min="1"
					max="127"
					value={session.settings.velocity}
					onchange={(e) =>
						session.update({
							velocity: Math.max(1, Math.min(127, Number(e.currentTarget.value) || 100))
						})}
				/>
			</label>
		</section>

		<section class="panel">
			<h2>Pads</h2>
			<div class="pads-preview">
				<Ocarina
					size={220}
					states={padStates}
					labels={session.showKeys ? 'keys' : session.settings.fingering === 'zelda' ? 'zelda' : 'finger'}
					playing={session.play}
					interactive
					oninput={(m, p) => session.setTouchInput(m, p)}
				/>
			</div>
		</section>

		<section class="panel">
			<h2>Data</h2>
			<div class="actions">
				<button type="button" class="btn" onclick={downloadExport}>Export</button>
				<button type="button" class="btn" onclick={() => fileInput?.click()}>Import</button>
				<button type="button" class="btn danger" onclick={() => session.panic()}>Panic</button>
				<input
					bind:this={fileInput}
					type="file"
					accept="application/json,.json"
					class="hidden-file"
					aria-label="Import file"
					onchange={onImportFile}
				/>
			</div>
			{#if importError}
				<p class="err" role="alert">{importError}</p>
			{/if}
		</section>
	</div>
</main>

<style>
	.settings {
		min-height: 100vh;
		max-width: 60rem;
		margin: 0 auto;
		padding: 2rem 1.5rem 3rem;
		padding-top: max(2rem, var(--status-bar-clearance));
		box-sizing: border-box;
	}

	.head {
		display: flex;
		align-items: center;
		gap: 1rem;
		margin-bottom: 1.5rem;
	}

	h1 {
		margin: 0;
		font-size: clamp(1.6rem, 3.5vw, 2.2rem);
		letter-spacing: 0.1em;
		text-transform: uppercase;
		color: var(--gold-bright);
	}

	.back {
		display: inline-flex;
		align-items: center;
		justify-content: center;
		width: 2.6rem;
		height: 2.6rem;
		border-radius: 50%;
		text-decoration: none;
		font-size: 1.2rem;
		color: var(--gold-bright);
		background: rgba(36, 25, 10, 0.78);
		border: 1.5px solid rgba(233, 196, 106, 0.42);
	}

	.panels {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(16.5rem, 1fr));
		gap: 1rem;
	}

	.panel {
		padding: 1.15rem 1.25rem;
		border-radius: 8px;
		background: linear-gradient(180deg, rgba(42, 30, 12, 0.85), rgba(18, 12, 5, 0.94));
		border: 1.5px solid rgba(233, 196, 106, 0.32);
		display: flex;
		flex-direction: column;
		gap: 0.8rem;
	}

	h2 {
		margin: 0 0 0.25rem;
		font-size: 1.05rem;
		letter-spacing: 0.08em;
		text-transform: uppercase;
		color: var(--gold);
	}

	.row {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 0.75rem;
		color: var(--parch);
	}

	select,
	input[type='number'] {
		background: rgba(13, 9, 4, 0.85);
		color: var(--gold-bright);
		border: 1px solid rgba(233, 196, 106, 0.4);
		border-radius: 4px;
		padding: 0.3rem 0.5rem;
		font-family: inherit;
	}

	.pads-preview {
		display: flex;
		justify-content: center;
		padding: 0.5rem 0;
	}

	.actions {
		display: flex;
		flex-wrap: wrap;
		gap: 0.6rem;
	}

	.btn {
		padding: 0.5rem 1rem;
		border-radius: 5px;
		font-family: var(--font-display), Georgia, serif;
		font-size: 0.85rem;
		color: var(--gold-bright);
		background: rgba(74, 54, 22, 0.72);
		border: 1px solid rgba(233, 196, 106, 0.45);
		cursor: pointer;
	}

	.btn.danger {
		border-color: rgba(229, 62, 62, 0.65);
		color: #feb2b2;
	}

	.hidden-file {
		display: none;
	}

	.mac-download {
		color: var(--gold-bright);
		text-underline-offset: 0.2em;
	}

	.tip {
		margin: 0;
		font-size: 0.9rem;
		color: var(--muted);
	}

	.err {
		margin: 0;
		font-size: 0.95rem;
		color: #feb2b2;
	}
</style>
