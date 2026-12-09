import { expect, test } from '@playwright/test';
import { installOcarinaSim } from './sim-ocarina';

test('shows 12 book cards, reflects learned state, and opens practice', async ({ page }) => {
	await installOcarinaSim(page);
	await page.addInitScript(() => {
		localStorage.setItem('oh.progress.v1', JSON.stringify(['zeldas-lullaby']));
	});

	await page.goto('/songbook');

	const cards = page.locator('a[href^="/practice/"]');
	await expect(cards).toHaveCount(12);

	const zelda = page.locator('a[href="/practice/zeldas-lullaby"]');
	await expect(zelda).toHaveAttribute('data-learned', 'true');

	await zelda.click();
	await expect(page).toHaveURL(/\/practice\/zeldas-lullaby$/);
});
