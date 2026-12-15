import { test, expect } from '@playwright/test';

test('RAM synth reads, edits and resets over SysEx', async ({ page }) => {
	await page.addInitScript(() => {
		const name = 'Ocarina USB-MIDI';
		const input = {
			name, state: 'connected', open: async () => {},
			onmidimessage: null as null | ((event: {data: number[]}) => void)
		};
		const defaults = [100,8,0,4,4,0,6,100,4,0,12,50];
		let values = [...defaults];
		let saved = [...defaults];
		let remaining = 15;
		const output = {
			name, state: 'connected',
			send(data: number[]) {
				if (![9,19].includes(data.length) || data.slice(0,5).join() !== '240,125,79,72,3' || data.at(-1) !== 247) return;
				if (data[5] === 4) values = data.slice(6,-1);
				if (data[5] === 1) values[data[6]] = data[7];
				if (data[5] === 2) values = [...defaults];
				if (data[5] === 5 && data.slice(6,-1).join() === values.join()) {
					saved = [...values];
					remaining--;
				}
				const state = saved.join() === values.join() ? 1 : 2;
				input.onmidimessage?.({data: [240,125,79,72,3,3,...values,state,remaining,247]});
			}
		};
		Object.defineProperty(navigator,'requestMIDIAccess',{value: async (opts?: MIDIOptions) => ({
			inputs: new Map(opts?.sysex ? [['in',input]] : []),
			outputs: new Map(opts?.sysex ? [['out',output]] : [])
		})});
	});
	await page.goto('/settings');
	await page.getByRole('button',{name:'Connect synth'}).click();
	const harmonic = page.getByRole('slider',{name:'2nd harmonic'});
	await expect(harmonic).toHaveValue('8');
	await harmonic.press('End');
	await expect(harmonic.locator('..')).toContainText('100%');
	await page.getByRole('button',{name:'Save to Ocarina'}).click();
	await expect(page.getByRole('button',{name:'Saved on Ocarina'})).toBeDisabled();
	await expect(page.getByText(/14 saves left/)).toBeVisible();
	await page.getByRole('button',{name:'Reset sound'}).click();
	await expect(harmonic).toHaveValue('8');
	const presets = page.getByLabel('Preset', {exact:true});
	await presets.selectOption({label:'Reed'});
	await expect(page.getByLabel('Waveform')).toHaveValue('4');
	await expect(harmonic).toHaveCount(0);
	const fine = page.getByRole('slider',{name:'Fine tune'});
	await fine.press('End');
	await expect(fine).toHaveAttribute('aria-valuetext','50 ct');
	page.once('dialog', dialog => dialog.accept('My reed'));
	await page.getByRole('button',{name:'Save…'}).click();
	await page.reload();
	await page.getByRole('button',{name:'Connect synth'}).click();
	await presets.selectOption({label:'My reed'});
	await expect(fine).toHaveValue('100');
	const download = page.waitForEvent('download');
	await page.getByRole('button',{name:'Export synth preset'}).click();
	const path = await (await download).path();
	await page.getByRole('button',{name:'Reset sound'}).click();
	page.once('dialog', dialog => dialog.accept());
	await page.getByLabel('Synth preset file').setInputFiles(path);
	await expect(fine).toHaveValue('100');
});

for (const supportsPatches of [false, true]) {
	test(`Free Play thumb modes on firmware ${supportsPatches ? 'with' : 'without'} Patch Selector`, async ({ page }) => {
		await page.addInitScript((supportsPatches) => {
			const name = 'Ocarina USB-MIDI';
			const input = {
				name, state: 'connected', open: async () => {},
				onmidimessage: null as null | ((event: { data: number[] }) => void)
			};
			let mode = 0;
			let extended = false;
			const output = {
				name, state: 'connected',
				send(data: number[]) {
					const [, , , , , command, index, value] = data;
					if (command === 0 && index === 0 && value >= 0 && value <= (supportsPatches ? 3 : 2))
						extended = value >= 2;
					else if (command === 10 && index === 0 && value >= 0 && value <= (supportsPatches ? 4 : 3)) mode = value;
					else return;
					input.onmidimessage?.({ data: [
						240,125,79,72,3,3,100,8,0,4,4,0,6,100,4,0,12,50,
						10,extended ? 99 : 3,...(extended ? [mode | (supportsPatches ? 8 : 0)] : []),247
					] });
				}
			};
			Object.defineProperty(navigator, 'requestMIDIAccess', { value: async () => ({
				inputs: new Map([['in',input]]), outputs: new Map([['out',output]])
			}) });
		}, supportsPatches);
		await page.goto('/settings');
		await page.getByRole('button', { name: 'Connect synth' }).click();
		const pads = page.getByRole('combobox', { name: 'Thumb pads' });
		await expect(pads).toHaveValue('0');
		const modes = ['Pitch Shift', 'Extra L/R', 'Octave Shift', 'Disabled'];
		if (supportsPatches) modes.push('Patch Selector');
		await expect(pads.locator('option')).toHaveCount(modes.length);
		for (const [value, label] of modes.entries()) {
			await pads.selectOption({ label });
			await expect(pads).toHaveValue(String(value));
		}
	});
}
