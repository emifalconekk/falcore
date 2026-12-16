import { expect, test } from '@playwright/test';
import { mockApi } from './fixtures';

test('Settings says when the server has no keys for notifications', async ({ page }) => {
  await mockApi(page, { 'GET /push/key': () => ({ publicKey: null }) });
  await page.goto('/ajustes');
  const card = page.getByText('Avisos en el celular').locator('..');
  await expect(card).toContainText('Falta configurar las notificaciones en el servidor.');
  await expect(page.getByRole('button', { name: 'Activar avisos' })).toHaveCount(0);
});

test.describe('with notifications not asked yet', () => {
  // Headless Chromium always answers "denied"; a phone that was never asked says "default".
  test.beforeEach(async ({ page }) => {
    await page.addInitScript(() => Object.defineProperty(Notification, 'permission', { get: () => 'default' }));
  });

  test('with keys on the server, Settings offers to turn the notices on', async ({ page }) => {
  await mockApi(page, { 'GET /push/key': () => ({ publicKey: 'BEl62iUYgUivxIkv69yViEuiBIa-Ib9-SkvMeAtA3LFgDzkrxZJjSgSnfckjBJuBkr3qBUYIHBQFLXYp5Nksh8U' }) });
  await page.goto('/ajustes');
  await expect(page.getByText('A las 20, si mañana hay tormenta')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Activar avisos' })).toBeVisible();
});
});

test('blocked notifications say where to turn them on', async ({ page }) => {
  await mockApi(page, { 'GET /push/key': () => ({ publicKey: 'BEl6' }) });
  await page.goto('/ajustes');
  await expect(page.getByText('Las notificaciones están bloqueadas')).toBeVisible();
});
