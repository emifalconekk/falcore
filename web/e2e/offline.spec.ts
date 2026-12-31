import { expect, test, type Page } from '@playwright/test';
import { mockApi, TODAY } from './fixtures';

type Signal = 'good' | 'none' | 'hanging';

/** The API with a signal that can drop, or accept requests and never answer them. */
async function withSignal(page: Page, overrides: Parameters<typeof mockApi>[1] = {}) {
  let signal: Signal = 'good';
  await mockApi(page, overrides);
  await page.route('**/api/**', (route) => {
    if (signal === 'good') return route.fallback();
    if (signal === 'none') return route.abort();
  });
  return (next: Signal) => { signal = next; };
}

const saved = (page: Page, path: string) => page.evaluate((key) => localStorage.getItem(key), `panel:${path}`);
test.beforeEach(async ({ page }) => {
  await page.clock.setFixedTime(new Date(`${TODAY}T15:00:00Z`));
});

const notice = (page: Page) => page.getByText(/^Sin conexión · datos de las \d{1,2}:\d{2}\./);

test('with a signal that never answers, the app opens at once with what it saved and then says so', async ({ page }) => {
  const setSignal = await withSignal(page);
  await page.goto('/');
  await expect(page.getByText('5 × 3 min a ritmo 5K')).toBeVisible();
  setSignal('hanging');
  await page.reload();
  await expect(page.getByText('5 × 3 min a ritmo 5K')).toBeVisible({ timeout: 3000 });
  await expect(notice(page)).toBeVisible({ timeout: 15_000 });
});

test('screens never opened are there without signal', async ({ page }) => {
  const chat = { id: 't5', title: 'Mi charla', kind: 'free', updatedAt: `${TODAY}T10:00:00Z`, pinned: false, preview: null };
  const setSignal = await withSignal(page, {
    'GET /threads': () => [chat],
    'GET /threads/t5': () => ({ id: 't5', title: 'Mi charla', messages: [{ id: 1, role: 'assistant', text: 'Mañana descansá.', at: '' }] }),
  });
  await page.goto('/');
  await expect.poll(() => saved(page, '/threads/t5')).not.toBeNull();
  setSignal('none');
  await page.reload();
  const nav = page.getByRole('navigation', { name: 'Secciones' });
  for (const tab of ['Calendario', 'Progreso', 'Sueño', 'Chat']) {
    await nav.getByRole('link', { name: tab, exact: true }).click();
    await expect(notice(page)).toBeVisible();
    await expect(page.getByText('No se pudo cargar')).toHaveCount(0);
  }
  await page.getByRole('link', { name: /Mi charla/ }).click();
  await expect(page.getByText('Mañana descansá.')).toBeVisible();
  await expect(page.getByLabel('Mensaje')).toBeDisabled();
  // Under the chat's fixed bar it would be cut off.
  const uncovered = await notice(page).evaluate((el) => {
    const { left, right, top, bottom } = el.getBoundingClientRect();
    return [top + 2, bottom - 2].every((y) => el.contains(document.elementFromPoint((left + right) / 2, y)));
  });
  expect(uncovered).toBe(true);
});

test('what needs signal is off without it, and comes back on its own with fresh data', async ({ page }) => {
  const setSignal = await withSignal(page);
  await page.goto('/');
  const watch = page.getByRole('button', { name: 'Mandar al reloj' });
  const sync = page.getByRole('button', { name: /Sincronizar Garmin/ });
  await expect(watch).toBeEnabled();
  setSignal('none');
  await page.reload();
  await expect(notice(page)).toBeVisible();
  await expect(watch).toBeDisabled();
  await expect(sync).toBeDisabled();

  setSignal('good');
  const refreshed = page.waitForResponse('**/api/today');
  await expect(notice(page)).toHaveCount(0, { timeout: 10_000 });
  await refreshed;
  await expect(watch).toBeEnabled();
  await expect(sync).toBeEnabled();
});

test('an expired session asks for the code and forgets the saved data', async ({ page }) => {
  let signedIn = true;
  await mockApi(page, { 'GET /auth/me': () => ({ signedIn, passkey: false }) });
  await page.goto('/');
  await expect.poll(() => saved(page, '/today')).not.toBeNull();
  signedIn = false;
  await page.route('**/api/today', (route) => route.fulfill({ status: 401, json: {} }));
  await page.reload();
  await expect(page.getByLabel('Código')).toBeVisible();
  expect(await saved(page, '/today')).toBeNull();
});

test('with the phone storage full, the oldest answers make way and the recent ones stay', async ({ page }) => {
  await mockApi(page, { 'GET /memory': () => [{ id: 1, category: 'Objetivo', text: 'x'.repeat(50_000), source: 'emilio', updatedAt: `${TODAY}T10:00:00Z` }] });
  await page.goto('/');
  await expect.poll(() => saved(page, '/today')).not.toBeNull();
  await page.evaluate(() => {
    localStorage.removeItem('panel:/memory');
    let size = 1_000_000;
    for (let i = 0; size > 0; i++) {
      try { localStorage.setItem(`panel:/old/${i}`, 'x'.repeat(size)); } catch { size = Math.floor(size / 2); }
    }
  });
  await page.goto('/ajustes/memoria');
  await expect.poll(() => saved(page, '/memory')).not.toBeNull();
  expect(await saved(page, '/today')).not.toBeNull();
});
