import { expect, test } from '@playwright/test';
import { mockApi } from './fixtures';

const CODE = 'a'.repeat(64);

test('Settings connects the widgets app with a one-time link', async ({ page }) => {
  await mockApi(page, { 'POST /native/code': () => ({ code: CODE }) });
  await page.goto('/ajustes');
  await page.getByRole('button', { name: 'Conectar la app' }).click();
  await expect(page.getByRole('link', { name: 'Abrir Falcore Widgets' })).toHaveAttribute('href', `falcore://pair?code=${CODE}`);
  await expect(page.getByText('El enlace sirve una vez y vence en 5 minutos.')).toBeVisible();
});

test('a connected app can be disconnected', async ({ page }) => {
  let connected = true;
  await mockApi(page, {
    'GET /native': () => ({ connected }),
    'DELETE /native': () => { connected = false; return { ok: true }; },
  });
  await page.goto('/ajustes');
  await expect(page.getByText('Conectada. Los widgets solo pueden leer los datos de Hoy.')).toBeVisible();
  await page.getByRole('button', { name: 'Desconectar' }).click();
  await expect(page.getByRole('button', { name: 'Conectar la app' })).toBeVisible();
});

test('says so when the link cannot be made', async ({ page }) => {
  await mockApi(page, { 'POST /native/code': (route) => route.fulfill({ status: 500, json: {} }) });
  await page.goto('/ajustes');
  await page.getByRole('button', { name: 'Conectar la app' }).click();
  await expect(page.getByText('No se pudo crear el enlace. Probá de nuevo.')).toBeVisible();
});
