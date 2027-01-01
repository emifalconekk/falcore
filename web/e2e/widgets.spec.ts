import { expect, test } from '@playwright/test';
import { mockApi } from './fixtures';

const TOKEN = 'b'.repeat(64);
const clipboard = (page: import('@playwright/test').Page) => page.evaluate(() => navigator.clipboard.readText());

test.beforeEach(async ({ context }) => { await context.grantPermissions(['clipboard-read', 'clipboard-write']); });

test('Settings opens the gallery', async ({ page }) => {
  await mockApi(page);
  await page.goto('/ajustes');
  await page.getByRole('link', { name: /Widgets del iPhone/ }).click();
  await expect(page.getByRole('heading', { name: 'Widgets' })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Abrir Scriptable' })).toHaveAttribute('href', 'scriptable:///add');
});

test('the steps give the shortcut that opens the app from a widget', async ({ page }) => {
  await openGallery(page);
  const step = page.getByRole('listitem').filter({ hasText: 'Atajos' });
  await expect(step).toContainText('Falcore');
  await expect(step).toContainText('webapp://localhost:4173/');
});

/** A panel that hands out a key and remembers whether there is one. */
async function openGallery(page: import('@playwright/test').Page, connected = false) {
  await mockApi(page, {
    'GET /native': () => ({ connected }),
    'POST /native/token': () => { connected = true; return { token: TOKEN }; },
    'DELETE /native': () => { connected = false; return { ok: true }; },
  });
  await page.goto('/ajustes/widgets');
}

test('tapping a widget copies its whole script, connected and with its style', async ({ page }) => {
  await openGallery(page);
  await expect(page.getByRole('button', { name: 'Copiar Corrida', exact: true })).toBeVisible();
  await page.getByRole('tab', { name: 'Sueño' }).click();
  await expect(page.getByRole('button', { name: 'Copiar Corrida', exact: true })).toHaveCount(0);
  const sleep = page.getByRole('button', { name: 'Copiar Sueño', exact: true });
  await expect(sleep.getByText('74')).toBeVisible();
  await sleep.click();
  await expect(page.getByText('Script copiado. Pegalo en un script nuevo de Scriptable.')).toBeVisible();
  const code = await clipboard(page);
  expect(code).toContain(TOKEN);
  expect(code).toContain('http://localhost:4173');
  expect(code).toContain('const WIDGET = "sueno";');
  await expect(page.getByRole('button', { name: 'Desconectar' })).toBeVisible();
  await page.getByRole('radio', { name: 'Claro' }).click();
  await sleep.click();
  await expect.poll(() => clipboard(page)).toContain('const WIDGET = "sueno claro";');
});

test('says so when the script cannot be made', async ({ page }) => {
  await mockApi(page, { 'POST /native/token': (route) => route.fulfill({ status: 500, json: {} }) });
  await page.goto('/ajustes/widgets');
  await page.getByRole('button', { name: 'Copiar Corrida', exact: true }).click();
  await expect(page.getByText('No se pudo copiar el script. Probá de nuevo.')).toBeVisible();
});

test('disconnecting stops the widgets', async ({ page }) => {
  await openGallery(page, true);
  await page.getByRole('button', { name: 'Desconectar' }).click();
  await expect(page.getByText('Desconectado. Los widgets ya no pueden leer tus datos.')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Desconectar' })).toHaveCount(0);
});

test('lock-screen widgets have no style, and nothing scrolls sideways', async ({ page }) => {
  await openGallery(page);
  await page.getByRole('radio', { name: 'Claro' }).click();
  await page.getByRole('tab', { name: 'Pantalla de bloqueo' }).click();
  await expect(page.getByRole('radio')).toHaveCount(0);
  await page.getByRole('button', { name: 'Copiar Sueño', exact: true }).click();
  await expect.poll(() => clipboard(page)).toContain('const WIDGET = "bloqueo-sueno";');
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
});
