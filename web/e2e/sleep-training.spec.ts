import { expect, test, type Page } from '@playwright/test';
import { mockApi, TODAY } from './fixtures';

async function openSleep(page: Page) {
  await page.clock.setFixedTime(new Date(`${TODAY}T15:00:00Z`));
  await mockApi(page);
  await page.goto('/sueno');
}

test('sleep and HRV: each night as a point, the average by how you slept, the cases and a clear difference', async ({ page }) => {
  await openSleep(page);
  await expect(page.getByRole('button', { name: 'Sueño y HRV' })).toContainText('Diferencia clara');
  await page.getByRole('button', { name: 'Sueño y HRV' }).click();
  const sheet = page.getByRole('dialog', { name: 'Sueño y HRV' });
  await expect(sheet.getByRole('img', { name: /Puntaje de cada noche contra la HRV/ })).toBeVisible();
  await expect(sheet).toContainText('14 noches');
  await expect(sheet).toContainText('69 ms');
  await expect(sheet).not.toContainText(/porque|provoca|hace que|por eso/i);
});

test('sleep after training: by kind of day and by hour, small groups not compared', async ({ page }) => {
  await openSleep(page);
  await expect(page.getByRole('button', { name: 'Sueño después de entrenar' })).toContainText('Sin diferencia clara');
  await page.getByRole('button', { name: 'Sueño después de entrenar' }).click();
  const sheet = page.getByRole('dialog', { name: 'Sueño después de entrenar' });
  const calidad = sheet.getByRole('row', { name: /Calidad/ });
  await expect(calidad).toContainText('3');
  await expect(calidad).toContainText('pocos casos');
  await expect(sheet).toContainText('Todavía no hay suficientes casos para comparar');
});

test('sleep in your runs: easy-run heart rate by the night before', async ({ page }) => {
  await openSleep(page);
  await page.getByRole('button', { name: 'El sueño en tus corridas' }).click();
  const sheet = page.getByRole('dialog', { name: 'El sueño en tus corridas' });
  await expect(sheet).toContainText('143 lpm');
  await expect(sheet).toContainText('Sin diferencia clara');
});
