import { expect, test, type Page } from '@playwright/test';
import { mockApi, session, today, TODAY } from './fixtures';

const done = { ...session, status: 'done', activityId: 'a7' };
const numbers = { km: 6.7, durationSec: 2400, paceSecPerKm: 358, avgHr: 153 };

async function openToday(page: Page, finished: object, posted: unknown[]) {
  await page.clock.setFixedTime(new Date(`${TODAY}T22:00:00Z`));
  await mockApi(page, {
    'GET /today': () => ({ ...today, upcoming: { day: 'today', session: done, alerts: [], moveOptions: [], finished: { ...numbers, ...finished } } }),
    'POST /activities/a7/chat': (_r, body) => { posted.push(body); return { id: 't7' }; },
  });
  await page.goto('/');
}

test('A1: today\'s done run shows its numbers and analyzes with the note', async ({ page }) => {
  const posted: unknown[] = [];
  await openToday(page, { analyzed: false, verdict: null }, posted);
  const card = page.locator('.card', { hasText: 'Entrenamiento terminado' });
  await expect(card).toContainText('6,7km');
  await expect(card).toContainText('5:58');
  await expect(card).toContainText('153');
  await expect(card.getByRole('tab')).toHaveCount(0);
  await expect(card.getByRole('button', { name: 'Mandar al reloj' })).toHaveCount(0);
  await card.getByRole('textbox', { name: 'Aclaración (opcional)' }).fill('Lo hice en cinta a 12 km/h');
  await card.getByRole('button', { name: 'Analizar' }).click();
  await expect(page).toHaveURL(/\/chat\/t7$/);
  expect(posted).toEqual([{ analyze: true, note: 'Lo hice en cinta a 12 km/h' }]);
});

test('A2: once analyzed, the card shows the verdict and Ver análisis', async ({ page }) => {
  const posted: unknown[] = [];
  await openToday(page, { analyzed: true, verdict: 'Umbral bien llevado.' }, posted);
  const card = page.locator('.card', { hasText: 'Umbral bien llevado.' });
  await expect(card).toContainText(session.title);
  await expect(card).toContainText('Hecha');
  await card.getByRole('button', { name: 'Ver análisis ›' }).click();
  await expect(page).toHaveURL(/\/chat\/t7$/);
});
