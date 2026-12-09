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

test('stage mode sends program, fires once-trigger, stops note on switch, and hides setlist when narrow', async ({
	page
}) => {
	await installOcarinaSim(page);
	await page.addInitScript(() => {
		localStorage.setItem('oh.setlist.v1', JSON.stringify(['song-of-storms', 'sarias-song']));
		localStorage.setItem(
			'oh.stage.v1',
			JSON.stringify({ 'song-of-storms': { channel: 2, program: 5 } })
		);
	});

	await page.goto('/stage');
	await page.getByTestId('midi-dot').click();

	// Re-selecting or entering stage with MIDI enabled sends program change on ch 2: [0xC1, 5]
	// (Enable MIDI after load, then switch back or verify after ArrowRight/ArrowLeft)
	await page.keyboard.press('ArrowRight');
	await page.keyboard.press('ArrowLeft');

	let sent = await page.evaluate(() => window.__sim.sent);
	expect(sent).toContainEqual([0xc1, 5]);

	// Play D F D' D F D' -> note-ons on ch 2 (0x91) and trigger [0x9F, 63, 127]
	const seq = [LOW_D, LOW_F, HIGH_D, LOW_D, LOW_F, HIGH_D];
	await page.evaluate((notes) => {
		for (const pads of notes) {
			for (let i = 0; i < 5; i++) window.__sim.frame(pads, true);
			window.__sim.frame(pads, false);
		}
	}, seq);

	sent = await page.evaluate(() => window.__sim.sent);
	expect(sent).toContainEqual([0x91, 62, 100]);
	expect(sent).toContainEqual([0x9f, 63, 127]);

	// Playing it again fires no second trigger
	const countBefore = sent.filter((m) => m[0] === 0x9f && m[1] === 63).length;
	await page.evaluate((notes) => {
		for (const pads of notes) {
			for (let i = 0; i < 5; i++) window.__sim.frame(pads, true);
			window.__sim.frame(pads, false);
		}
	}, seq);
	sent = await page.evaluate(() => window.__sim.sent);
	expect(sent.filter((m) => m[0] === 0x9f && m[1] === 63).length).toBe(countBefore);

	// Holding F on ch 2 and pressing ArrowRight sends note-off [0x81, 65, 0]
	await page.evaluate((pads) => {
		for (let i = 0; i < 5; i++) window.__sim.frame(pads, true);
	}, LOW_F);
	await page.keyboard.press('ArrowRight');
	sent = await page.evaluate(() => window.__sim.sent);
	expect(sent).toContainEqual([0x81, 65, 0]);

	// Narrow viewport hides [data-setlist]
	await page.evaluate(() => (document.fullscreenElement ? document.exitFullscreen() : undefined));
	await page.setViewportSize({ width: 600, height: 800 });
	await expect(page.locator('[data-setlist]')).toBeHidden();
});
