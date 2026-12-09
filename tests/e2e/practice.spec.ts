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

// Song of Storms: LowD (62), LowF (65), HighD (74), LowD (62), LowF (65), HighD (74)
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

test('playing Song of Storms cleanly marks it learned', async ({ page }) => {
	await installOcarinaSim(page);
	await page.goto('/practice/song-of-storms');

	await expect(page.getByRole('heading', { name: "Song of Storms" })).toBeVisible();

	const seq = [LOW_D, LOW_F, HIGH_D, LOW_D, LOW_F, HIGH_D];
	await page.evaluate((notes) => {
		for (const pads of notes) {
			for (let i = 0; i < 5; i++) window.__sim.frame(pads, true);
			window.__sim.frame(pads, false);
		}
	}, seq);

	await expect(page.locator('[data-learned="true"]')).toBeVisible();
});
