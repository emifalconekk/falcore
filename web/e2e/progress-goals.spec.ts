import { expect, test, type Page } from '@playwright/test';
import { mockApi } from './fixtures';

async function openGoals(page: Page) {
  await mockApi(page);
  await page.goto('/progreso?ver=metas');
}

test('a race goal shows the predicted time against the target, what is left, days and when it would be reached', async ({ page }) => {
  await openGoals(page);
  const card = page.getByRole('button', { name: 'Meta 5K sub-22' });
  await expect(card).toContainText('23:15');
  await expect(card).toContainText('22:00');
  await expect(card).toContainText('faltan 1:15');
  await expect(card).toContainText('56 días');
  await expect(card).toContainText('llegarías el 20 abr');
});

test('a sleep goal shows the nights met this week, the streak and the dots', async ({ page }) => {
  await openGoals(page);
  const card = page.getByRole('button', { name: 'Meta Dormir 7 h o más' });
  await expect(card).toContainText('6 de 7 noches');
  await expect(card).toContainText('Racha 1');
  await expect(card.getByRole('img')).toBeVisible();
});

test('a reached goal goes to Cumplidas with its date', async ({ page }) => {
  await openGoals(page);
  const done = page.getByRole('region', { name: 'Cumplidas' });
  await expect(done).toContainText('10K < 55:00');
  await expect(done).toContainText('20 feb');
  await expect(page.getByRole('button', { name: 'Meta 10K < 55:00' })).toHaveCount(0);
});

test('the race goal sheet: VDOT towards the goal with its projection, and past attempts', async ({ page }) => {
  await openGoals(page);
  await page.getByRole('button', { name: 'Meta 5K sub-22' }).click();
  const sheet = page.getByRole('dialog', { name: '5K sub-22' });
  await expect(sheet.getByRole('img', { name: /VDOT hacia la meta/ })).toBeVisible();
  await expect(sheet).toContainText('Pide VDOT 44,6');
  await expect(sheet).toContainText('10 feb');
  await expect(sheet).toContainText('23:30');
  await expect(sheet.getByRole('button', { name: 'Chatear sobre esto' })).toBeAttached();
});

test('the sleep goal sheet: percent met, chart against the target and the nights it was not met', async ({ page }) => {
  await openGoals(page);
  await page.getByRole('button', { name: 'Meta Dormir 7 h o más' }).click();
  const sheet = page.getByRole('dialog', { name: 'Dormir 7 h o más' });
  await expect(sheet).toContainText('67 %');
  await expect(sheet.getByRole('img', { name: /contra la meta/ })).toBeVisible();
  await expect(sheet.getByRole('region', { name: 'Noches sin cumplir' })).toContainText('6 h 12');
});
