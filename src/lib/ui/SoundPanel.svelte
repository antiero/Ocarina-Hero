<script lang="ts">
	import factory from '#lib/engine/synth-presets.json';

	type Patch = {name: string; values: number[]};
	let {values, limits, send}: {
		values: number[];
		limits: number[];
		send: (command: number, ...payload: number[]) => void;
	} = $props();

	const key = 'oh.synth.v2';
	const waves = ['Blend','Sine','Triangle','Square','Saw'];
	const labels = ['Volume','2nd harmonic','3rd harmonic','Attack','Release','Waveform',
		'Decay','Sustain','Vibrato rate','Depth','Transpose','Fine tune'];
	let problem = $state('');
	let saved = $state<Patch[]>(readLibrary());
	let file: HTMLInputElement;
	const patches = $derived([...factory,...saved]);
	const current = $derived(patches.findLastIndex(p => p.values.every((v,i) => v === values[i])));

	function valid(p: Patch) {
		return typeof p?.name === 'string' && p.name.trim() && p.name.length <= 48 &&
			Array.isArray(p.values) && p.values.length === limits.length &&
			p.values.every((v,i) => Number.isInteger(v) && v >= 0 && v <= limits[i]);
	}

	function readLibrary(): Patch[] {
		try { return JSON.parse(localStorage.getItem(key) ?? '[]').filter(valid); }
		catch { return []; }
	}

	function store(p: Patch) {
		if (!valid(p)) { problem = 'Use a valid preset with a name up to 48 characters.'; return; }
		if (saved.some(item => item.name === p.name) && !confirm('Replace your saved preset?')) return;
		const next = [...saved.filter(item => item.name !== p.name),p];
		try {
			localStorage.setItem(key, JSON.stringify(next));
			saved = next;
			problem = '';
			send(4,...p.values);
		} catch { problem = 'Could not save in this browser.'; }
	}

	function save() {
		const name = prompt('Save preset in this browser')?.trim();
		if (name) store({name,values:[...values]});
	}

	async function load() {
		const selected = file.files?.[0];
		file.value = '';
		if (!selected) return;
		try { store(JSON.parse(await selected.text())); }
		catch { problem = 'Choose an Ocarina Synth preset.'; }
	}

	function download() {
		const preset = patches[current] ?? {name:'My sound',values};
		const a = document.createElement('a');
		a.href = URL.createObjectURL(new Blob([JSON.stringify(preset)],{type:'application/json'}));
		a.download = 'Ocarina sound.json';
		a.click();
		setTimeout(() => URL.revokeObjectURL(a.href),1000);
	}

	function display(i: number, v: number) {
		if ([3,4,6].includes(i)) return (1 << v) + ' ms';
		if (i === 8) return (v+1) + ' Hz';
		if (i === 9) return v + ' ct';
		if (i === 10) return (v-12) + ' st';
		if (i === 11) return (v-50) + ' ct';
		return v + '%';
	}
</script>

<div class="line">
	<select aria-label="Preset" value={current} onchange={(e) => send(4,...patches[+e.currentTarget.value].values)}>
		<option value={-1} disabled>Custom</option>
		{#each factory as patch, i}
			<option value={i}>{patch.name}</option>
		{/each}
		{#if saved.length}
			<optgroup label="My sounds">
				{#each saved as patch, i}
					<option value={factory.length+i}>{patch.name}</option>
				{/each}
			</optgroup>
		{/if}
	</select>
	<button onclick={save} title="Save in this browser">Save…</button>
</div>
<label class="line">Waveform
	<select value={values[5]} onchange={(e) => send(1,5,+e.currentTarget.value)}>
		{#each waves as wave,i}<option value={i}>{wave}</option>{/each}
	</select>
</label>
{#each [values[5] === 0 ? [0,1,2] : [0],[3,6,7,4],[8,9,10,11]] as group}
	<div class="group">
		{#each group as i (i)}
			<label>
				<span class="line">{labels[i]}<span>{display(i,values[i])}</span></span>
				<input type="range" min="0" max={limits[i]} value={values[i]} aria-label={labels[i]}
					aria-valuetext={display(i,values[i])} oninput={(e) => send(1,i,e.currentTarget.valueAsNumber)} />
			</label>
		{/each}
	</div>
{/each}
<div class="line actions">
	<button aria-label="Import synth preset" onclick={() => file.click()}>Import</button>
	<button aria-label="Export synth preset" onclick={download}>Export</button>
	<button onclick={() => send(2,0,0)}>Reset sound</button>
</div>
<input aria-label="Synth preset file" hidden type="file" bind:this={file} accept=".json" onchange={load} />
{#if problem}<small role="alert">{problem}</small>{/if}

<style>
	.line { display:flex; gap:.45rem; align-items:center; justify-content:space-between; color:var(--parch); }
	.line span { font-variant-numeric:tabular-nums; color:var(--gold); }
	.actions { flex-wrap:wrap; font-size:.9rem; }
	.group { display:grid; gap:.45rem; border-top:1px solid #e9c46a38; padding-top:.65rem; }
	input[type="range"] { width:100%; margin:.3rem 0 0; accent-color:var(--gold); }
	select,button { font:inherit; color:var(--gold-bright); border:1px solid #e9c46a66;
		border-radius:5px; background:#120c05; padding:.35rem .45rem; cursor:pointer; }
	select { min-width:0; flex:1; }
</style>
