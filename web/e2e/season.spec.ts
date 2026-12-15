import { expect, test } from '@playwright/test';
import { mockApi } from './fixtures';

// Mid-season afternoons in Montevideo, with the accent ink the active tab shows.
const SEASONS = [
  { date: '2030-12-15', season: 'summer', ink: 'rgb(255, 155, 115)' },
  { date: '2030-04-15', season: 'autumn', ink: 'rgb(240, 194, 107)' },
  { date: '2030-07-15', season: 'winter', ink: 'rgb(141, 188, 255)' },
  { date: '2030-10-15', season: 'spring', ink: 'rgb(187, 166, 255)' },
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
  const sleepBlue = await page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--blue').trim());
  expect(sleepBlue).toBe('#0a84ff');
});

test('Today underlines its title with the season accent, other screens do not', async ({ page }) => {
  await page.clock.setFixedTime(new Date('2030-12-15T15:00:00Z'));
  await mockApi(page);
  await page.goto('/');
  const rule = () => page.getByRole('heading', { level: 1 }).evaluate((h) => getComputedStyle(h, '::after').backgroundImage);
  await expect.poll(rule).toContain('rgb(255, 122, 77)');
  await page.getByRole('navigation', { name: 'Secciones' }).getByRole('link', { name: 'Calendario' }).click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Calendario');
  expect(await rule()).toBe('none');
});
