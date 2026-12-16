import { expect, test } from '@playwright/test';
import { gym, mockApi } from './fixtures';

test('Progreso → Gimnasio never shows an exercise as a bare number', async ({ page }) => {
  await mockApi(page, { 'GET /gym': () => gym });
  await page.goto('/progreso?ver=gimnasio');
  await expect(page.locator('main')).not.toContainText(/Ejercicio \d+/);
  await page.getByRole('button', { name: /Rutina Pierna/ }).click();
  const sheet = page.getByRole('dialog');
  await expect(sheet).toContainText('Sentadilla');
  await expect(sheet).not.toContainText(/Ejercicio \d+/);
});
