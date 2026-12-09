import { expect, test } from '@playwright/test';
import { installOcarinaSim } from './sim-ocarina';

declare global {
	interface Window {
		__sim: {
			sent: number[][];
			frame(pads: string[], play: boolean): void;
			disconnect(): void;
		};
	}
}

const LOW_C = [
	'left_index',
	'left_middle',
	'left_ring',
	'left_pinky',
	'right_index',
	'right_middle',
	'right_ring',
	'right_pinky',
	'left_thumb',
	'right_thumb'
];

test('persists MIDI channel & octave, and rejects bad import files', async ({ page }) => {
	await installOcarinaSim(page);
	await page.goto('/settings');

	const outputSelect = page.getByLabel('MIDI Output');
	await expect(outputSelect).toContainText('IAC Bus 1');
	await outputSelect.selectOption({ label: 'IAC Bus 1' });

	const channelInput = page.getByLabel('MIDI Channel');
	await channelInput.fill('3');
	await channelInput.dispatchEvent('change');

	const octaveSelect = page.getByLabel('Octave');
	await octaveSelect.selectOption('1');

	// Reload and verify settings persisted
	await page.reload();
	await expect(page.getByLabel('MIDI Channel')).toHaveValue('3');
	await expect(page.getByLabel('Octave')).toHaveValue('1');

	// Play LowC -> channel 3 (0x92), MIDI 60 + 12 = 72, velocity 100
	await page.evaluate((pads) => {
		for (let i = 0; i < 6; i++) window.__sim.frame(pads, true);
	}, LOW_C);

	const sent = await page.evaluate(() => window.__sim.sent);
	expect(sent).toContainEqual([0x92, 72, 100]);

	// Importing a bad file shows a single error line and preserves the 12 book songs
	await page.getByLabel('Import file').setInputFiles({
		name: 'bad.json',
		mimeType: 'application/json',
		buffer: Buffer.from('{not valid')
	});

	await expect(page.getByRole('alert')).toBeVisible();

	await page.goto('/songbook');
	await expect(page.locator('a[href^="/practice/"]')).toHaveCount(12);
});
