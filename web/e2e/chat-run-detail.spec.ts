import { expect, test } from '@playwright/test';
import { mockApi, TODAY } from './fixtures';

const parts = [
  { kind: 'text', text: 'Las tres series salieron parejas.' },
  { kind: 'block', block: { type: 'series', title: 'Series · Umbral 3x10', reps: [
    { n: 1, seconds: 600, meters: 2000, paceSecKm: 300, avgHr: 173, steadyHr: 175, maxHr: 180 },
    { n: 2, seconds: 600, meters: 1950, paceSecKm: 308, avgHr: 178, steadyHr: null, maxHr: 185 },
  ] } },
  { kind: 'block', block: { type: 'hr', title: 'FC durante la corrida · Cinta suave', ceiling: 145, minutesAbove: 17,
    paceAtHr: { hr: 140, secKm: 400 }, points: Array.from({ length: 60 }, (_, i) => ({ t: i * 30, hr: i < 20 ? 140 : 175 })) } },
];

test('the rep table and the heart rate during the run, drawn from the run data', async ({ page }) => {
  await page.clock.setFixedTime(new Date(`${TODAY}T15:00:00Z`));
  await mockApi(page, { 'GET /threads/t7': () => ({ id: 't7', title: 'Umbral', coach: { state: 'ok', resetsOn: null }, messages: [{ id: 2, role: 'assistant', text: '', parts, at: '' }] }) });
  await page.goto('/chat/t7');
  const table = page.getByRole('table', { name: 'Series · Umbral 3x10' });
  await expect(table.getByRole('row')).toHaveCount(3);
  await expect(table.getByRole('row').nth(1)).toContainText('10:00');
  await expect(table.getByRole('row').nth(1)).toContainText('2,0 km');
  await expect(table.getByRole('row').nth(1)).toContainText('5:00');
  await expect(table.getByRole('row').nth(1)).toContainText('175');
  await expect(table.getByRole('row').nth(2)).toContainText('—');
  await expect(page.getByRole('img', { name: /FC durante la corrida.*techo de suave 145/ })).toBeVisible();
  await expect(page.getByText('17 min arriba del techo de suave')).toBeVisible();
  await expect(page.getByText('A 140 lpm: 6:40/km')).toBeVisible();
});
