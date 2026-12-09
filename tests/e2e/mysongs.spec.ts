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

const LOW_D = [
	'left_index',
	'left_middle',
	'left_ring',
	'left_pinky',
	'right_index',
	'right_middle',
	'right_ring',
	'left_thumb',
	'right_thumb'
];
const LOW_F = [
	'left_index',
	'left_middle',
	'left_ring',
	'left_pinky',
	'right_index',
	'left_thumb',
	'right_thumb'
];
const HIGH_D = ['left_pinky', 'right_thumb'];

test('records a song, saves it to songbook, and opens practice', async ({ page }) => {
	await installOcarinaSim(page);
	await page.goto('/songs/new');

	await page.getByLabel('Title').fill('Storm Riff');
	await page.getByRole('button', { name: 'Record' }).click();

	await page.evaluate((notes) => {
		for (const pads of notes) {
			for (let i = 0; i < 6; i++) window.__sim.frame(pads, true);
			window.__sim.frame(pads, false);
		}
	}, [LOW_D, LOW_F, HIGH_D]);

	await page.getByRole('button', { name: 'Stop' }).click();
	await page.getByRole('button', { name: 'Save' }).click();

	await expect(page).toHaveURL(/\/songbook$/);
	const card = page.locator('a', { hasText: 'Storm Riff' });
	await expect(card).toBeVisible();
	await card.click();
	await expect(page.getByRole('heading', { name: 'Storm Riff' })).toBeVisible();
});
