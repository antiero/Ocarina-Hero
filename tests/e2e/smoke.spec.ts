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

const HIGH_A = ['left_index', 'left_middle', 'left_pinky', 'left_thumb', 'right_thumb'];
const HIGH_B = ['left_index', 'left_pinky', 'left_thumb', 'right_thumb'];
const HIGH_D = ['left_pinky', 'right_thumb'];

test('full flow: home -> songbook -> practice -> stage trigger & hidden-tab MIDI with zero external requests', async ({
	page
}) => {
	const errors: string[] = [];
	const externalRequests: string[] = [];

	page.on('console', (msg) => {
		if (msg.type() === 'error') errors.push(msg.text());
	});
	page.on('pageerror', (err) => errors.push(err.message));
	page.on('request', (req) => {
		const u = new URL(req.url());
		if (u.hostname !== 'localhost' && u.hostname !== '127.0.0.1') {
			externalRequests.push(req.url());
		}
	});

	await installOcarinaSim(page);
	await page.goto('/');

	await page.getByTestId('midi-dot').click();
	await page.getByRole('link', { name: 'Songbook' }).click();
	await page.locator('a[href$="/practice/zeldas-lullaby"]').click();
	await expect(page.getByRole('heading', { name: "Zelda's Lullaby" })).toBeVisible();

	const lullaby = [HIGH_B, HIGH_D, HIGH_A, HIGH_B, HIGH_D, HIGH_A];
	await page.evaluate((notes) => {
		for (const pads of notes) {
			for (let i = 0; i < 5; i++) window.__sim.frame(pads, true);
			window.__sim.frame(pads, false);
		}
	}, lullaby);
	await expect(page.locator('[data-learned="true"]')).toBeVisible();

	await page.goto('/stage');
	await page.getByTestId('midi-dot').click();
	await page.evaluate((notes) => {
		for (const pads of notes) {
			for (let i = 0; i < 5; i++) window.__sim.frame(pads, true);
			window.__sim.frame(pads, false);
		}
	}, lullaby);

	let sent = await page.evaluate(() => window.__sim.sent);
	expect(sent).toContainEqual([0x9f, 60, 127]);

	// Hidden tab still sends MIDI
	await page.evaluate((pads) => {
		Object.defineProperty(document, 'visibilityState', { value: 'hidden', configurable: true });
		window.requestAnimationFrame = () => 0;
		document.dispatchEvent(new Event('visibilitychange'));
		for (let i = 0; i < 5; i++) window.__sim.frame(pads, true);
	}, HIGH_D);

	sent = await page.evaluate(() => window.__sim.sent);
	expect(sent).toContainEqual([0x90, 74, 100]);

	expect(errors).toEqual([]);
	expect(externalRequests).toEqual([]);
});
