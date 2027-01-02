import { expect, test } from '@playwright/test';
import { activities, mockApi, today } from './fixtures';

const felt = activities.map((a, i) => (i === 0 ? { ...a, feel: 4, rpe: 8 } : i === 1 ? { ...a, feel: 2, rpe: 10 } : i === 2 ? { ...a, feel: null, rpe: 3 } : a));
const detail = (feel: number | null, rpe: number | null) => ({
  activity: { ...activities[0]!, feel, rpe }, tempC: 21, aerobicTe: 3.1, vdot: 41.5, threadId: null, analyzed: false, hr: null, series: null,
});

test('the list shows the face and the effort of each run, and nothing where there is none', async ({ page }) => {
  await mockApi(page, { 'GET /activities': () => felt });
  await page.goto('/actividades');
  const rows = page.locator('.card.list').first().getByRole('button');
  await expect(rows.nth(0).getByRole('img', { name: 'Sensación buena, esfuerzo 8 de 10' })).toBeVisible();
  await expect(rows.nth(1).getByRole('img', { name: 'Sensación mala, esfuerzo 10 de 10' })).toBeVisible();
  // A number alone would read as a count of messages.
  await expect(rows.nth(2).getByRole('img')).toHaveCount(0);
  await expect(rows.nth(3).getByRole('img')).toHaveCount(0);
  const color = (row: number) => rows.nth(row).locator('.face').evaluate((e) => getComputedStyle(e).color);
  expect(await color(0)).not.toBe(await color(1));
});

test('the faces line up with and without a chat, and the detail of a long run takes one line', async ({ page }) => {
  const long = { ...felt[1]!, date: '2030-02-28', distanceKm: 12.5, avgHr: 156, threadId: 't2' };
  await mockApi(page, { 'GET /activities': () => [{ ...felt[0]!, threadId: null }, long] });
  await page.goto('/actividades');
  const details = page.locator('.act .am');
  const lines = (row: number) => details.nth(row).evaluate((e) => Math.round(e.clientHeight / parseFloat(getComputedStyle(e).lineHeight)));
  await expect(details).toHaveCount(2);
  expect(await lines(1)).toBe(1);
  const left = (row: number) => page.locator('.act .face').nth(row).evaluate((e) => e.getBoundingClientRect().left);
  // Within half a pixel: the width of a digit is not a whole number.
  expect(await left(0)).toBeCloseTo(await left(1), 0);
});

test('the run shows the face that was chosen, its word and the effort bar', async ({ page }) => {
  await mockApi(page, { 'GET /activities': () => felt, 'GET /activities/a0': () => detail(4, 8) });
  await page.goto('/actividades?detalle=actividad:a0');
  const sheet = page.getByRole('dialog');
  await expect(sheet.getByText('Cómo la sentiste')).toBeVisible();
  await expect(sheet.getByText('Buena', { exact: true })).toBeVisible();
  await expect(sheet.getByText('8 de 10', { exact: true })).toBeVisible();
  await expect(sheet.locator('.face')).toHaveCount(5);
  await expect(sheet.locator('.face.on')).toHaveCount(1);
  await expect(sheet.locator('.effort-bar .on')).toHaveCount(8);
});

test('a run with nothing logged does not show that part', async ({ page }) => {
  await mockApi(page, { 'GET /activities': () => felt, 'GET /activities/a0': () => detail(null, null) });
  await page.goto('/actividades?detalle=actividad:a0');
  await expect(page.getByRole('dialog').getByText('21 °C')).toBeVisible();
  await expect(page.getByText('Cómo la sentiste')).toHaveCount(0);
});

test('with only the effort, the faces stay out', async ({ page }) => {
  await mockApi(page, { 'GET /activities': () => felt, 'GET /activities/a0': () => detail(null, 3) });
  await page.goto('/actividades?detalle=actividad:a0');
  await expect(page.getByRole('dialog').getByText('3 de 10', { exact: true })).toBeVisible();
  await expect(page.getByRole('dialog').locator('.face')).toHaveCount(0);
});

test('the last run of Today shows it too', async ({ page }) => {
  await mockApi(page, { 'GET /today': () => ({ ...today, lastRun: { ...today.lastRun, feel: 5, rpe: 4 } }) });
  await page.goto('/?detalle=lastRun');
  await expect(page.getByRole('dialog').getByText('Muy buena', { exact: true })).toBeVisible();
  await expect(page.getByRole('dialog').getByText('4 de 10', { exact: true })).toBeVisible();
});
