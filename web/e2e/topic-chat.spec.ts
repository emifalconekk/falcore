import { expect, test } from '@playwright/test';
import { mockApi } from './fixtures';

test('a chat about a topic opens empty, titled with the topic, waiting for the question', async ({ page }) => {
  await mockApi(page, {
    'POST /threads': () => ({ id: 't5' }),
    'GET /threads/t5': () => ({ id: 't5', title: 'Mi HRV', messages: [] }),
  });
  await page.goto('/chat/nueva?pedido=hrv');
  await expect(page).toHaveURL(/\/chat\/t5$/);
  await expect(page.getByRole('heading', { name: 'Mi HRV' })).toBeVisible();
  await expect(page.getByText('Preguntale lo que quieras sobre esto: ya sabe de qué se habla.')).toBeVisible();
  await expect(page.locator('.bub')).toHaveCount(0);
  await expect(page.getByRole('textbox', { name: 'Mensaje' })).toBeFocused();
});

test('when the chat cannot open, it says why', async ({ page }) => {
  await mockApi(page, { 'POST /threads': (route) => route.fulfill({ status: 500, json: {} }) });
  await page.goto('/chat/nueva?pedido=hrv');
  await expect(page.getByText('El servidor falló al abrir la charla. Probá de nuevo en un rato.')).toBeVisible();
});
