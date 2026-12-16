import { expect, test } from '@playwright/test';
import { mockApi, TODAY } from './fixtures';

test('a chart ends with the date of its last point, and says hoy only when that is today', async ({ page }) => {
  await page.clock.setFixedTime(new Date(`${TODAY}T15:00:00Z`));
  await mockApi(page);
  await page.goto('/progreso?ver=gimnasio');
  await page.getByRole('button', { name: /^Rutina Pierna/ }).click();
  const chart = page.getByRole('dialog', { name: 'Pierna' }).getByRole('img', { name: /Volumen por sesión/ });
  // The routine's last session was on 5 mar, the day before TODAY.
  await expect(chart.locator('text').last()).toHaveText('5 mar');
});
