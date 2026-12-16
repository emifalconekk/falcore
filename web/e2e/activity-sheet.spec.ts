import { expect, test } from '@playwright/test';
import { mockApi, TODAY } from './fixtures';

const detail = {
  activity: { id: 'a0', date: '2030-03-05', sport: 'run', surface: 'street', name: 'Rodaje 1', distanceKm: 8, durationMin: 48, paceSecPerKm: 360, avgHr: 140, load: 80, threadId: null },
  tempC: 21, aerobicTe: 3.1, vdot: 41.5, threadId: null, analyzed: false, hr: null,
  series: { type: 'series', title: 'Series · Rodaje 1', reps: [{ n: 1, seconds: 300, meters: 1000, paceSecKm: 300, avgHr: 171, steadyHr: 172, maxHr: 176 }] },
};

test('tapping an activity opens how it went in a sheet, without leaving Activities, and Ir al chat opens its chat', async ({ page }) => {
  await page.clock.setFixedTime(new Date(`${TODAY}T15:00:00Z`));
  const created: string[] = [];
  await mockApi(page, {
    'GET /activities/a0': () => detail,
    'POST /activities/a0/chat': () => { created.push('a0'); return { id: 't5' }; },
    'GET /threads/t5': () => ({ id: 't5', title: 'Rodaje 1', messages: [] }),
  });
  await page.goto('/actividades');
  await page.getByRole('button', { name: /Rodaje 1\b/ }).first().click();
  const sheet = page.getByRole('dialog', { name: 'Rodaje 1' });
  await expect(sheet).toContainText(/8\s*km/);
  await expect(sheet).toContainText('6:00');
  await expect(sheet).toContainText('140 lpm');
  await expect(sheet).toContainText('21 °C');
  await expect(sheet.getByRole('table', { name: 'Series · Rodaje 1' })).toBeVisible();
  expect(new URL(page.url()).pathname).toBe('/actividades');
  expect(created).toEqual([]);
  await sheet.getByRole('button', { name: 'Ir al chat' }).click();
  await expect(page).toHaveURL(/\/chat\/t5$/);
});

test('opening Charla nueva and going back leaves no new chat', async ({ page }) => {
  let posts = 0;
  await mockApi(page, { 'POST /threads': () => { posts++; return { id: 't1' }; } });
  await page.goto('/chat');
  await page.getByLabel('Nueva charla').click();
  await expect(page.getByRole('heading', { name: 'Charla nueva' })).toBeVisible();
  await page.getByRole('button', { name: 'Atrás' }).click();
  await expect(page.getByRole('heading', { name: 'Charlas' })).toBeVisible();
  expect(posts).toBe(0);
});
