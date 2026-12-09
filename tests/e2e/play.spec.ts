import { expect, test } from '@playwright/test';
import { HIGH_D, installOcarinaSim, LOW_D } from './sim-ocarina';

declare global {
	interface Window {
		__sim: {
			sent: number[][];
			frame(pads: string[], play: boolean): void;
			disconnect(): void;
		};
	}
}

test('auto-reconnects, sends MIDI while visible and hidden, and sends note-off on disconnect', async ({
	page
}) => {
	await installOcarinaSim(page);
	await page.goto('/');

	// 1. Auto-reconnects on load and shows connected status
	const hidDot = page.getByTestId('hid-dot');
	await expect(hidDot).toHaveAttribute('data-status', 'connected');

	// 2. Enable MIDI, then hold HighD with PLAY for 6 frames -> [0x90, 74, 100]
	const midiDot = page.getByTestId('midi-dot');
	await midiDot.click();
	await expect(midiDot).toHaveAttribute('data-status', 'ready');

	await page.evaluate((pads) => {
		for (let i = 0; i < 6; i++) window.__sim.frame(pads, true);
	}, HIGH_D);

	let sent = await page.evaluate(() => window.__sim.sent);
	expect(sent).toContainEqual([0x90, 74, 100]);

	// 3. Hide page and stub rAF to never fire; hold LowD with PLAY -> [0x90, 62, 100]
	await page.evaluate((pads) => {
		Object.defineProperty(document, 'visibilityState', { value: 'hidden', configurable: true });
		window.requestAnimationFrame = () => 0;
		document.dispatchEvent(new Event('visibilitychange'));
		for (let i = 0; i < 6; i++) window.__sim.frame(pads, true);
	}, LOW_D);

	sent = await page.evaluate(() => window.__sim.sent);
	expect(sent).toContainEqual([0x90, 62, 100]);

	// 4. Unplugging dispatches disconnect -> [0x80, 62, 0]
	await page.evaluate(() => {
		window.__sim.disconnect();
	});

	await expect(hidDot).toHaveAttribute('data-status', 'disconnected');
	sent = await page.evaluate(() => window.__sim.sent);
	expect(sent).toContainEqual([0x80, 62, 0]);
});

test('shows a calm browser recommendation when WebHID is unsupported', async ({ page }) => {
	await page.addInitScript(() => {
		Object.defineProperty(navigator, 'hid', { value: undefined, configurable: true });
	});
	await page.goto('/');
	await expect(page.getByRole('status')).toContainText('Chromium-based desktop browser');
});
