import { expect, test, type Page } from '@playwright/test';
import { mockApi } from './fixtures';

async function openGym(page: Page) {
  await mockApi(page);
  await page.goto('/progreso?ver=gimnasio');
}

test('the gym tab: streak, sets per muscle group this week, routines and sessions with their records', async ({ page }) => {
  await openGym(page);
  await expect(page.getByRole('button', { name: 'Series por grupo muscular' })).toBeVisible();
  await expect(page.getByText('Piernas')).toBeVisible();
  await expect(page.getByRole('button', { name: /^Rutina Pierna/ })).toBeVisible();
  await expect(page.getByRole('button', { name: /^Sesión Pierna del 5 mar/ })).toContainText('Récord');
  await expect(page.getByText('llegan cuando openGym las exponga')).toHaveCount(0);
});

test('a session sheet: each exercise with its sets, records, duration, volume and chat', async ({ page }) => {
  await openGym(page);
  await page.getByRole('button', { name: /^Sesión Pierna del 5 mar/ }).click();
  const sheet = page.getByRole('dialog', { name: 'Pierna · 5 mar' });
  await expect(sheet).toContainText('62 min');
  await expect(sheet).toContainText('2.760 kg');
  await expect(sheet).toContainText('65 × 8 · 65 × 8');
  await expect(sheet).toContainText('Récord en Sentadilla');
  // The new chat replaces this address as soon as it starts: listen before tapping.
  const opened = page.waitForURL(/\/chat\/nueva\?pedido=gymSession%3A2030-03-05$/);
  await sheet.getByRole('button', { name: 'Chatear sobre esto' }).click();
  await opened;
});

test('a routine sheet: how often, volume over time and its exercises, which open their own sheet', async ({ page }) => {
  await openGym(page);
  await page.getByRole('button', { name: /^Rutina Pierna/ }).click();
  const sheet = page.getByRole('dialog', { name: 'Pierna' });
  await expect(sheet).toContainText('1 vez por semana');
  await expect(sheet.getByRole('img', { name: /Volumen por sesión/ })).toBeVisible();
  await sheet.getByRole('button', { name: 'Curl femoral' }).click();
  await expect(page.getByRole('dialog', { name: 'Curl femoral' })).toBeVisible();
});

test('an exercise sheet: estimated 1RM and working weight over time, records, progression rule and chat', async ({ page }) => {
  await openGym(page);
  await page.getByRole('button', { name: /^Sesión Pierna del 5 mar/ }).click();
  await page.getByRole('dialog', { name: 'Pierna · 5 mar' }).getByRole('button', { name: 'Sentadilla' }).click();
  const sheet = page.getByRole('dialog', { name: 'Sentadilla' });
  await expect(sheet).toContainText('82,3');
  await expect(sheet.getByRole('img', { name: /1RM estimado/ })).toBeVisible();
  await expect(sheet.getByRole('img', { name: /Peso de trabajo/ })).toBeVisible();
  await expect(sheet).toContainText('Progresión lineal');
  await expect(sheet).toContainText('5 mar');
  // The new chat replaces this address as soon as it starts: listen before tapping.
  const opened = page.waitForURL(/\/chat\/nueva\?pedido=gymExercise%3Asq$/);
  await sheet.getByRole('button', { name: 'Chatear sobre esto' }).click();
  await opened;
});

test('the muscle groups sheet: sets per group and week', async ({ page }) => {
  await openGym(page);
  await page.getByRole('button', { name: 'Series por grupo muscular' }).click();
  const sheet = page.getByRole('dialog', { name: 'Series por grupo muscular' });
  await expect(sheet.getByRole('img', { name: /Piernas/ })).toBeVisible();
  await expect(sheet.getByRole('img', { name: /Espalda/ })).toBeVisible();
});
