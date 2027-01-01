import { expect, test } from '@playwright/test';
import { mockApi } from './fixtures';

test('no scroll bar shows while scrolling, on the page or inside a sheet, and both still scroll', async ({ page }) => {
  await mockApi(page);
  await page.goto('/');
  await expect(page.getByRole('button', { name: 'VDOT', exact: true })).toBeVisible();
  expect(await page.evaluate(() => getComputedStyle(document.documentElement).scrollbarWidth)).toBe('none');
  await page.mouse.move(195, 400);
  await page.mouse.wheel(0, 300);
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBeGreaterThan(0);

  // Short enough for the sheet not to fit.
  await page.setViewportSize({ width: 390, height: 420 });
  await page.getByRole('button', { name: 'VDOT', exact: true }).click();
  const body = page.getByRole('dialog').locator('.sheet-body');
  expect(await body.evaluate((el) => getComputedStyle(el).scrollbarWidth)).toBe('none');
  await body.hover();
  await page.mouse.wheel(0, 300);
  await expect.poll(() => body.evaluate((el) => el.scrollTop)).toBeGreaterThan(0);
});
