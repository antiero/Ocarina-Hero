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
	await expect(page.getByRole('status')).toContainText('WebHID + WebMIDI support');
	await expect(page.getByRole('link', { name: 'Play' })).toBeVisible();
});

test('plays via QWERTY keyboard and multi-touch virtual pads without physical ocarina', async ({
	page
}) => {
	await installOcarinaSim(page);
	await page.goto('/play');

	const midiDot = page.getByTestId('midi-dot');
	await midiDot.click();
	await expect(midiDot).toHaveAttribute('data-status', 'ready');

	// Toggle Keys labels on, then blur button so Space acts as breath/blow
	await page.getByRole('button', { name: 'Keys' }).click();
	await expect(page.locator('.ocarina text', { hasText: 'F' })).toBeVisible();
	await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur());

	// Hold left_pinky (KeyF) + right_thumb (KeyN) + Space (blow) -> HighD (MIDI 74, D5) in 12-hole mode
	await page.keyboard.down('KeyF');
	await page.keyboard.down('KeyN');
	await page.keyboard.down('Space');
	await expect(page.locator('.note-display')).toContainText('D5');

	let sent = await page.evaluate(() => window.__sim.sent);
	expect(sent).toContainEqual([0x90, 74, 100]);

	await page.keyboard.up('Space');
	await page.keyboard.up('KeyF');
	await page.keyboard.up('KeyN');

	// Enable Tap mode and multi-touch virtual pads: left_pinky (101) + right_thumb (102)
	await page.getByRole('button', { name: 'Tap' }).click();
	await page.evaluate(() => {
		const svg = document.querySelector('svg.ocarina')!;
		const p1 = svg.querySelector('[data-pad="left_pinky"]')!.getBoundingClientRect();
		const p2 = svg.querySelector('[data-pad="right_thumb"]')!.getBoundingClientRect();
		svg.dispatchEvent(
			new PointerEvent('pointerdown', {
				pointerId: 101,
				pointerType: 'touch',
				clientX: p1.left + p1.width / 2,
				clientY: p1.top + p1.height / 2,
				bubbles: true
			})
		);
		svg.dispatchEvent(
			new PointerEvent('pointerdown', {
				pointerId: 102,
				pointerType: 'touch',
				clientX: p2.left + p2.width / 2,
				clientY: p2.top + p2.height / 2,
				bubbles: true
			})
		);
	});

	await expect(page.locator('.note-display')).toContainText('D5');
	sent = await page.evaluate(() => window.__sim.sent);
	expect(sent.filter((m) => m[0] === 0x90 && m[1] === 74).length).toBeGreaterThanOrEqual(2);

	await page.evaluate(() => {
		const svg = document.querySelector('svg.ocarina')!;
		svg.dispatchEvent(new PointerEvent('pointerup', { pointerId: 101, bubbles: true }));
		svg.dispatchEvent(new PointerEvent('pointerup', { pointerId: 102, bubbles: true }));
	});
});
