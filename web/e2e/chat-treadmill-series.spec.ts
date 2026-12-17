import { expect, test, type Page } from '@playwright/test';
import { mockApi, TODAY } from './fixtures';

const reps = [
  { n: 1, seconds: 480, meters: 1500, paceSecKm: null, avgHr: 160, steadyHr: 161, maxHr: 168 },
  { n: 2, seconds: 480, meters: 1600, paceSecKm: null, avgHr: 168, steadyHr: 169, maxHr: 175 },
];

async function openSeries(page: Page, treadmill: object) {
  await page.clock.setFixedTime(new Date(`${TODAY}T15:00:00Z`));
  const parts = [{ kind: 'block', block: { type: 'series', title: 'Series · Cinta umbral', reps, treadmill } }];
  await mockApi(page, { 'GET /threads/t8': () => ({ id: 't8', title: 'Cinta umbral', coach: { state: 'ok', resetsOn: null }, messages: [{ id: 2, role: 'assistant', text: '', parts, at: '' }] }) });
  await page.goto('/chat/t8');
  return page.getByRole('table', { name: 'Series · Cinta umbral' });
}

test('a treadmill rep table shows the pace at the athlete\'s speed and leaves out the watch\'s pace and distance', async ({ page }) => {
  const table = await openSeries(page, { kmh: [12.6, 12.6], from: 'athlete' });
  await expect(page.getByText('4:46/km · según tu aclaración', { exact: true })).toBeVisible();
  await expect(table.getByRole('columnheader')).toHaveText(['#', 'Tiempo', 'FC estable', 'Máx.']);
  await expect(table.getByRole('row').nth(1)).toContainText('161');
});

test('without the athlete\'s speed, the plan\'s', async ({ page }) => {
  await openSeries(page, { kmh: [12.2, 12.6], from: 'plan' });
  await expect(page.getByText('4:46–4:55/km · del plan', { exact: true })).toBeVisible();
});
