import { expect, test, type Page } from '@playwright/test';
import { mockApi, TODAY } from './fixtures';

async function openSleep(page: Page) {
  await page.clock.setFixedTime(new Date(`${TODAY}T15:00:00Z`));
  await mockApi(page);
  await page.goto('/sueno');
}

test('the Sleep tab has no schedule plan nor streaks, and the week shows when you slept', async ({ page }) => {
  await openSleep(page);
  await expect(page.getByText('Plan de horario')).toHaveCount(0);
  await expect(page.getByText(/Racha 08:00|Racha ≥ 80/)).toHaveCount(0);
  await expect(page.getByRole('img', { name: /Horarios de los últimos 7 días/ })).toBeVisible();
});

test('the night sheet: stages through the night, HRV and resting HR against your range, Body Battery, wake-ups and chat', async ({ page }) => {
  await openSleep(page);
  await page.getByRole('button', { name: 'Anoche' }).click();
  const sheet = page.getByRole('dialog', { name: 'Noche del 6 mar' });
  await expect(sheet.getByRole('img', { name: /Fases hora por hora/ })).toBeVisible();
  await expect(sheet).toContainText('rango 55–70');
  await expect(sheet).toContainText('arriba de tu rango');
  await expect(sheet).toContainText('+58');
  await expect(sheet).toContainText('2 veces');
  // The new chat replaces this address as soon as it starts: listen before tapping.
  const opened = page.waitForURL(/\/chat\/nueva\?pedido=noche%3A2030-03-06$/);
  await sheet.getByRole('button', { name: 'Chatear sobre esto' }).click();
  await opened;
});

test('the trend sheet: score, hours, when you slept and how regular it is', async ({ page }) => {
  await openSleep(page);
  await page.getByRole('button', { name: 'Últimos 7 días' }).click();
  const sheet = page.getByRole('dialog', { name: 'Cómo venís durmiendo' });
  await expect(sheet.getByRole('img', { name: /Puntaje de sueño/ })).toBeVisible();
  await expect(sheet.getByRole('img', { name: /Horas por noche/ })).toBeVisible();
  await expect(sheet.getByRole('img', { name: /Horarios del último mes/ })).toBeVisible();
  await expect(sheet).toContainText('±18 min');
});
