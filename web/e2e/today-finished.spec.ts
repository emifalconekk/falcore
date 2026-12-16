import { expect, test, type Page } from '@playwright/test';
import { mockApi, session, today, TODAY } from './fixtures';

const done = { ...session, status: 'done', activityId: 'a7' };

async function openToday(page: Page, finished: object, posted: unknown[]) {
  await page.clock.setFixedTime(new Date(`${TODAY}T22:00:00Z`));
  await mockApi(page, {
    'GET /today': () => ({ ...today, upcoming: { day: 'today', session: done, alerts: [], moveOptions: [], finished } }),
    'POST /activities/a7/chat': (_r, body) => { posted.push(body); return { id: 't7' }; },
  });
  await page.goto('/');
}

test('today\'s done run says Entrenamiento terminado and analyzes with the note', async ({ page }) => {
  const posted: unknown[] = [];
  await openToday(page, { analyzed: false, verdict: null }, posted);
  const card = page.locator('.card', { hasText: 'Entrenamiento terminado' });
  await expect(card).toBeVisible();
  await expect(card.getByRole('button', { name: 'Mandar al reloj' })).toHaveCount(0);
  await card.getByRole('textbox', { name: 'Aclaración (opcional)' }).fill('Lo hice en cinta a 12 km/h');
  await card.getByRole('button', { name: 'Analizar' }).click();
  await expect(page).toHaveURL(/\/chat\/t7$/);
  expect(posted).toEqual([{ analyze: true, note: 'Lo hice en cinta a 12 km/h' }]);
});

test('once analyzed, the card shows the verdict and Ver análisis', async ({ page }) => {
  const posted: unknown[] = [];
  await openToday(page, { analyzed: true, verdict: 'Umbral bien llevado.' }, posted);
  const card = page.locator('.card', { hasText: 'Entrenamiento terminado' });
  await expect(card).toContainText('Umbral bien llevado.');
  await card.getByRole('button', { name: 'Ver análisis' }).click();
  await expect(page).toHaveURL(/\/chat\/t7$/);
});
