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

test('copies the connected code once made', async ({ page }) => {
  let connected = false;
  await mockApi(page, { 'GET /native': () => ({ connected }), 'POST /native/token': () => { connected = true; return { token: TOKEN }; } });
  await page.goto('/ajustes/widgets');
  await page.getByRole('button', { name: 'Copiar el código' }).click();
  await expect(page.getByText('Código copiado. Pegalo en un script nuevo de Scriptable.')).toBeVisible();
  const code = await clipboard(page);
  expect(code).toContain(TOKEN);
  expect(code).toContain('http://localhost:4173');
  await expect(page.getByRole('button', { name: 'Desconectar' })).toBeVisible();
});

test('says so when the code cannot be made', async ({ page }) => {
  await mockApi(page, { 'POST /native/token': (route) => route.fulfill({ status: 500, json: {} }) });
  await page.goto('/ajustes/widgets');
  await page.getByRole('button', { name: 'Copiar el código' }).click();
  await expect(page.getByText('No se pudo copiar el código. Probá de nuevo.')).toBeVisible();
});

test('disconnecting stops the widgets', async ({ page }) => {
  let connected = true;
  await mockApi(page, { 'GET /native': () => ({ connected }), 'DELETE /native': () => { connected = false; return { ok: true }; } });
  await page.goto('/ajustes/widgets');
  await page.getByRole('button', { name: 'Desconectar' }).click();
  await expect(page.getByRole('button', { name: 'Copiar el código', exact: true })).toBeVisible();
});

test('filters by theme and copies a widget\'s name, with its style', async ({ page }) => {
  await mockApi(page);
  await page.goto('/ajustes/widgets');
  await expect(page.getByRole('button', { name: 'Copiar Corrida', exact: true })).toBeVisible();
  await page.getByRole('tab', { name: 'Sueño' }).click();
  await expect(page.getByRole('button', { name: 'Copiar Corrida', exact: true })).toHaveCount(0);
  const sleep = page.getByRole('button', { name: 'Copiar Sueño', exact: true });
  await expect(sleep.getByText('74')).toBeVisible();
  await sleep.click();
  await expect(page.getByText('Copiado: sueno')).toBeVisible();
  expect(await clipboard(page)).toBe('sueno');
  await page.getByRole('radio', { name: 'Claro' }).click();
  await sleep.click();
  expect(await clipboard(page)).toBe('sueno claro');
});

test('lock-screen widgets have no style, and nothing scrolls sideways', async ({ page }) => {
  await mockApi(page);
  await page.goto('/ajustes/widgets');
  await page.getByRole('radio', { name: 'Claro' }).click();
  await page.getByRole('tab', { name: 'Pantalla de bloqueo' }).click();
  await expect(page.getByRole('radio')).toHaveCount(0);
  await page.getByRole('button', { name: 'Copiar Sueño', exact: true }).click();
  expect(await clipboard(page)).toBe('bloqueo-sueno');
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
});
