import { expect, test, type Locator, type Page } from '@playwright/test';
import { mockApi, TODAY } from './fixtures';

test.beforeEach(async ({ page }) => {
  await page.clock.setFixedTime(new Date(`${TODAY}T15:00:00Z`));
  await mockApi(page);
});

async function openHrv(page: Page) {
  await page.goto('/');
  await page.getByRole('button', { name: 'HRV', exact: true }).click();
  const sheet = page.getByRole('dialog', { name: 'HRV de hoy' });
  await sheet.evaluate((el) => Promise.all(el.getAnimations().map((a) => a.finished)));
  return sheet;
}

/** Scrolls the chart into view and waits: scrolling a half-height sheet grows it, and the chart moves meanwhile. */
async function showChart(page: Page, chart: Locator) {
  await chart.scrollIntoViewIfNeeded();
  await page.locator('.sheet').evaluateAll((sheets) => Promise.all(sheets.flatMap((el) => el.getAnimations().map((a) => a.finished))));
  await chart.scrollIntoViewIfNeeded();
}

/**
 * A finger that lands on the chart at `from` (0 left edge, 1 right edge) and slides to `to`, drifting down a bit like a real thumb.
 * It stays down: the returned function lifts it.
 */
async function slideFinger(page: Page, chart: Locator, from: number, to: number) {
  await showChart(page, chart);
  const box = (await chart.boundingBox())!;
  const at = (t: number, i: number) => ({ x: box.x + box.width * t, y: box.y + box.height / 2 + i * 3 });
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [at(from, 0)] });
  for (let i = 1; i <= 10; i++) await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [at(from + ((to - from) * i) / 10, i)] });
  return () => cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
}

test('sliding a finger over a chart reads each day, and lifting it goes back to today', async ({ page }) => {
  const sheet = await openHrv(page);
  const chart = sheet.getByRole('img', { name: /^HRV/ });
  await expect(chart).toContainText('79 ms');
  await showChart(page, chart);
  const scrollTop = () => page.locator('.sheet-body').evaluate((el) => el.scrollTop);
  // The grown sheet may still clamp its scroll for a moment: read it once it holds still.
  let scrolled = -1;
  await expect.poll(async () => scrolled === (scrolled = await scrollTop()), { intervals: [100] }).toBe(true);

  const lift = await slideFinger(page, chart, 0.5, 0.02);
  await expect(chart).toContainText('5 feb · 50 ms');
  // The screen stays still under the finger: no scroll, and the sheet is not dragged.
  expect(await scrollTop()).toBe(scrolled);
  await expect(sheet).toBeVisible();

  await lift();
  await expect(chart).not.toContainText('5 feb · 50 ms');
  await expect(chart).toContainText('79 ms');
});

test('the period picker starts on Mes and Año groups by week', async ({ page }) => {
  const sheet = await openHrv(page);
  const picker = sheet.getByRole('radiogroup', { name: 'Período' });
  await expect(picker.getByRole('radio', { name: 'Mes' })).toHaveAttribute('aria-checked', 'true');
  await picker.getByRole('radio', { name: 'Año' }).click();
  const chart = sheet.getByRole('img', { name: /^HRV/ });
  await expect(chart).toContainText('102 ms');
  await slideFinger(page, chart, 0.5, 0.99);
  await expect(chart).toContainText('sem. 4 mar · 102 ms');
});

test('Progress charts answer to the finger and change period too', async ({ page }) => {
  await page.goto('/progreso');
  const km = page.getByRole('img', { name: /^Km corridos/ });
  await page.getByRole('radiogroup', { name: 'Período' }).nth(1).getByRole('radio', { name: 'Semana' }).click();
  await slideFinger(page, km, 0.5, 0.01);
  await expect(km).toContainText('28 feb · 50 km');
});
