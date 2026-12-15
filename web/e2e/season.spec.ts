import { expect, test } from '@playwright/test';
import { mockApi } from './fixtures';

// Mid-season afternoons in Montevideo, with the accent ink the active tab shows.
const SEASONS = [
  { date: '2030-12-15', season: 'summer', ink: 'rgb(255, 199, 74)' },
  { date: '2030-04-15', season: 'autumn', ink: 'rgb(248, 147, 90)' },
  { date: '2030-07-15', season: 'winter', ink: 'rgb(166, 220, 255)' },
  { date: '2030-10-15', season: 'spring', ink: 'rgb(163, 224, 106)' },
] as const;

for (const { date, season, ink } of SEASONS) {
  test(`on ${date} the app wears the ${season} accent`, async ({ page }) => {
    await page.clock.setFixedTime(new Date(`${date}T15:00:00Z`));
    await mockApi(page);
    await page.goto('/');
    await expect(page.locator('html')).toHaveAttribute('data-season', season);
    const activeTab = page.getByRole('navigation', { name: 'Secciones' }).getByRole('link', { name: 'Hoy' });
    await expect(activeTab).toHaveCSS('color', ink);
  });

}

test('the season follows Montevideo, not UTC, at the turn of the month', async ({ page }) => {
  // 01:00 UTC on March 1st is still February 28th in Montevideo.
  await page.clock.setFixedTime(new Date('2030-03-01T01:00:00Z'));
  await mockApi(page);
  await page.goto('/');
  await expect(page.locator('html')).toHaveAttribute('data-season', 'summer');
});

test('data colors do not follow the season', async ({ page }) => {
  await page.clock.setFixedTime(new Date('2030-12-15T15:00:00Z'));
  await mockApi(page);
  await page.goto('/');
  const runBlue = await page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--blue').trim());
  expect(runBlue).toBe('#0a84ff');
});
