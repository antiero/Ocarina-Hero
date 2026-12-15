<script lang="ts">
	import { onDestroy } from 'svelte';

	import SoundPanel from './SoundPanel.svelte';

	const limits = [100,100,100,10,10,4,10,100,9,50,24,100];
	const header = [240,125,79,72,3];
	let storage = $state(0);
	let remaining = $state(0);
	let supportsSplit = $state(false);
	const thumbModes = ['Pitch Shift', 'Extra L/R', 'Octave Shift', 'Disabled', 'Patch Selector'];
	let supportsPatchSelector = $state(false);
	let thumbMode = $state<number | null>(null);
	let split = $state(false);
	let saving = $state(false);
	const saveLabel = $derived(saving ? 'Saving…' : ['Storage unavailable','Saved on Ocarina',
		'Save to Ocarina','','Storage full','Save unverified'][storage]);
	let values = $state<number[]>([]);
	let message = $state('Requires Synth 0.3.0 or RAM trial 3.');
	let busy = $state(false);
	let input: MIDIInput | undefined;
	let output: MIDIOutput | undefined;
	let timer: ReturnType<typeof setTimeout>;

	function disconnect(reason: string) {
		clearTimeout(timer);
		if (input) input.onmidimessage = input.onstatechange = null;
		if (output) output.onstatechange = null;
		input = output = undefined;
		values = [];
		thumbMode = null;
		supportsPatchSelector = false;
		saving = false;
		storage = 0;
		busy = false;
		message = reason;
	}
	onDestroy(() => disconnect(''));

	function send(command: number, ...payload: number[]) {
		if (!output) return;
		try {
			clearTimeout(timer);
			timer = setTimeout(() => disconnect(saving ? 'Save unconfirmed. Reconnect to check.' : 'No reply. Try or install Synth 0.3.0 and reconnect.'), 1600);
			output.send([...header,command,...payload,247]);
		} catch {
			disconnect('Reconnect your ocarina.');
		}
	}

	async function connect() {
		if (!navigator.requestMIDIAccess) {
			message = 'Use a browser with Web MIDI, such as Chrome.';
			return;
		}
		busy = true;
		try {
			const midi = await navigator.requestMIDIAccess({ sysex: true });
			const matches = (port: MIDIPort) => port.state === 'connected' && /Ocarina USB-MIDI/i.test(port.name ?? '');
			const ins = Array.from(midi.inputs.values()).filter(matches);
			const outs = Array.from(midi.outputs.values()).filter(matches);
			if (ins.length !== 1 || outs.length !== 1) return disconnect('Connect one Ocarina USB-MIDI.');
			input = ins[0];
			output = outs[0];
			input.onstatechange = output.onstatechange = () => {
				if (input?.state !== 'connected' || output?.state !== 'connected') disconnect('Ocarina disconnected.');
			};
			input.onmidimessage = (event) => {
				const data = Array.from(event.data ?? []);
				if ((data.length !== 21 && data.length !== 22) || data.at(-1) !== 247 || ![...header,3].every((v,i) => data[i] === v)) return;
				const thumbDetail = data.length === 22 ? data[20] : null;
				if (thumbDetail !== null && thumbDetail >= 16) return;
				const mode = thumbDetail === null ? null : thumbDetail & 7;
				if (mode !== null && mode >= thumbModes.length) return;
				const next = data.slice(6,18);
				const code = data[18];
				const persistent = code >= 32 && code <= 95;
				const hasSplit = (persistent || code === 10) && (data[19] & 32) !== 0;
				const detail = hasSplit ? data[19] & 31 : data[19];
				const nextStorage = persistent ? code & 7 : [8,9,10].includes(code) ? 0 : code;
				if (next.some((v,i) => v > limits[i]) || ![0,1,2,4,5].includes(nextStorage) ||
					detail > (code === 10 ? 3 : persistent ? 16 : 15)) return;
				storage = nextStorage;
				thumbMode = mode;
				supportsPatchSelector = ((thumbDetail ?? 0) & 8) !== 0;
				remaining = code === 10 ? 0 : detail;
				supportsSplit = hasSplit || code === 8 || code === 9;
				split = code === 9 || (hasSplit && (data[19] & 64) !== 0);
				saving = false;
				clearTimeout(timer);
				busy = false;
				values = next;
				message = storage === 5 ? 'Readback failed. Reconnect before trying again.' :
					storage === 0 ? 'No verified preset storage. Edits stay in RAM.' :
					'Startup sound. ' + remaining + ' saves left.';
			};
			await input.open();
			send(0,0,0);
			send(0,0,1);
			send(0,0,2);
			send(0,0,3);
		} catch {
			disconnect('Allow MIDI and SysEx access, then try again.');
		}
	}
</script>

{#if values.length}
	<fieldset disabled={saving}>
		{#if thumbMode !== null}
			<label title="In Patch Selector, left steps back and right steps forward through factory patches.">
				Thumb pads
				<select value={thumbMode} onchange={(event) => {
					const mode = Number(event.currentTarget.value);
					event.currentTarget.value = String(thumbMode);
					send(10,0,mode);
				}}>
					{#each thumbModes.slice(0, supportsPatchSelector ? undefined : -1) as label, mode (label)}
						<option value={mode}>{label}</option>
					{/each}
				</select>
			</label>
		{/if}
		<SoundPanel {values} {limits} {send} />
		{#if supportsSplit}
			<label title="Lower the five left pads by one octave in Free Play.">
				<input type="checkbox" checked={split} onchange={(event) => {
					const enabled = event.currentTarget.checked;
					event.currentTarget.checked = split;
					send(6,0,Number(enabled));
				}} />
				Octave Split
			</label>
		{/if}
	</fieldset>
	<button disabled={saving || storage !== 2} onclick={() => {
		saving = true;
		send(5,...values,...(supportsSplit ? [Number(split) + 2 * (thumbMode ?? 0)] : []));
	}} title="Keep USB connected until verified">{saveLabel}</button>
{:else}
	<button disabled={busy} onclick={connect}>{busy ? 'Connecting…' : 'Connect synth'}</button>
{/if}
<small aria-live="polite">{message}</small>

<style>
	fieldset { display:grid; gap:.8rem; border:0; padding:0; margin:0; min-width:0; }
	button:disabled { opacity:.7; cursor:default; }
	button { background:transparent; color:var(--gold-bright); font:inherit; padding:.55rem;
		border:1px solid #e9c46a66; border-radius:6px; cursor:pointer; }
	small { color:var(--parch); opacity:.8; }
</style>
