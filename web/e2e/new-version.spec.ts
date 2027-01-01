import { expect, test, type Page } from '@playwright/test';
import { mockApi } from './fixtures';

// The real service worker only changes with a deploy, so the test plays its part and counts how often the page loads.
type FakeWorker = EventTarget & { updates: number };

async function openApp(page: Page, path: string, { installed = true, answers = {} }: { installed?: boolean; answers?: Parameters<typeof mockApi>[1] } = {}) {
  await page.addInitScript((controlled) => {
    sessionStorage.setItem('loads', String(Number(sessionStorage.getItem('loads') ?? 0) + 1));
    const worker = Object.assign(new EventTarget(), {
      updates: 0, controller: controlled ? {} : null, ready: new Promise(() => {}),
      register: async () => ({}), getRegistration: async () => ({ update: async () => { worker.updates++; } }),
    });
    Object.defineProperty(navigator, 'serviceWorker', { value: worker });
  }, installed);
  await mockApi(page, answers);
  await page.goto(path);
  await expect(page.getByRole('navigation', { name: 'Secciones' })).toBeVisible();
}

const arrive = (page: Page) => page.evaluate(() => { navigator.serviceWorker.dispatchEvent(new Event('controllerchange')); });
const loads = (page: Page) => page.evaluate(() => Number(sessionStorage.getItem('loads'))).catch(() => 0);
const comeBack = (page: Page) => page.evaluate(() => { document.dispatchEvent(new Event('visibilitychange')); });

test('a new version shows as soon as it arrives', async ({ page }) => {
  await openApp(page, '/');
  await arrive(page);
  await expect.poll(() => loads(page)).toBe(2);
});

test('the first install does not load the page again', async ({ page }) => {
  await openApp(page, '/', { installed: false });
  await arrive(page);
  await page.waitForTimeout(500);
  expect(await loads(page)).toBe(1);
});

test('a new version waits while something is being written, and shows on coming back once the box is empty', async ({ page }) => {
  await openApp(page, '/chat/nueva');
  const box = page.getByRole('textbox', { name: 'Mensaje' });
  await box.fill('¿Cómo dormí?');
  await arrive(page);
  await comeBack(page);
  await page.waitForTimeout(500);
  expect(await loads(page)).toBe(1);
  await expect(box).toHaveValue('¿Cómo dormí?');
  await box.fill('');
  await comeBack(page);
  await expect.poll(() => loads(page)).toBe(2);
});

test('coming back to the app looks for a new version', async ({ page }) => {
  await openApp(page, '/');
  await comeBack(page);
  await expect.poll(() => page.evaluate(() => (navigator.serviceWorker as unknown as FakeWorker).updates)).toBe(1);
});

test('the first message of a new chat is not sent again with the new version', async ({ page }) => {
  let sent = 0;
  await openApp(page, '/chat/nueva');
  await page.route('**/api/threads/t1/messages', async (route) => { sent++; await route.fallback(); });
  await page.getByRole('textbox', { name: 'Mensaje' }).fill('¿Cómo dormí?');
  await page.getByRole('button', { name: 'Enviar' }).click();
  await expect(page.getByText('Dale, vamos con eso.')).toBeVisible();
  await arrive(page);
  await expect.poll(() => loads(page)).toBe(2);
  await expect(page.getByText('Dale, vamos con eso.')).toBeVisible();
  await page.waitForTimeout(500);
  expect(sent).toBe(1);
});

test('a new version waits while a change is on its way', async ({ page }) => {
  let answer = () => {};
  const answered = new Promise<void>((resolve) => { answer = resolve; });
  await openApp(page, '/chat/nueva', { answers: { 'POST /threads': async () => { await answered; return { id: 't9' }; } } });
  await page.getByRole('button', { name: '¿Cómo dormí?' }).click();
  await arrive(page);
  await page.waitForTimeout(500);
  expect(await loads(page)).toBe(1);
  answer();
  await expect(page).toHaveURL(/\/chat\/t9$/);
});

test('a new version waits while something can still be undone', async ({ page }) => {
  await openApp(page, '/ajustes/metas', { answers: { 'DELETE /goals/1': () => ({ ok: true }) } });
  await page.getByRole('button', { name: /^Borrar/ }).first().click();
  await expect(page.getByRole('button', { name: 'Deshacer' })).toBeVisible();
  await arrive(page);
  await page.waitForTimeout(500);
  expect(await loads(page)).toBe(1);
});
