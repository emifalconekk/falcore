import { expect, test } from '@playwright/test';
import { gym, mockApi } from './fixtures';

test('a routine shows how often in words and how its volume changed, with its arrow', async ({ page }) => {
  const routine = { ...gym.routines[0]!, perWeek: 0.6, change: { from: 2640, to: 2760, pct: 5 } };
  await mockApi(page, { 'GET /gym': () => ({ ...gym, routines: [routine] }) });
  await page.goto('/progreso?ver=gimnasio');
  await expect(page.getByRole('button', { name: /^Rutina Pierna/ })).toContainText('1 vez cada 2 semanas');
  await page.getByRole('button', { name: /^Rutina Pierna/ }).click();
  const sheet = page.getByRole('dialog', { name: 'Pierna' });
  await expect(sheet).toContainText('1 vez cada 2 semanas');
  await expect(sheet).toContainText('↑ +5 %');
  await expect(sheet).toContainText('De 2.640 kg en la primera sesión a 2.760 kg en la última.');
  await expect(sheet).not.toContainText('Progresión —');
});
