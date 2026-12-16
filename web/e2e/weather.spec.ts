import { expect, test } from '@playwright/test';
import { mockApi, today, TODAY } from './fixtures';

test('the best hour to run shows the dew point it weighed', async ({ page }) => {
  await page.clock.setFixedTime(new Date(`${TODAY}T15:00:00Z`));
  await mockApi(page, { 'GET /today': () => ({ ...today, bestHour: { time: '20:00', tempC: 21, dewC: 14 } }) });
  await page.goto('/');
  await expect(page.getByText(/20:00 · 21 °C · rocío 14 °C/)).toBeVisible();
});

test('with no good hour left today, the card says so and gives tomorrow\'s best in 24 h', async ({ page }) => {
  await mockApi(page, { 'GET /today': () => ({ ...today, bestHour: { time: '06:00', tempC: 13, dewC: 10, tomorrow: true } }) });
  await page.goto('/');
  await expect(page.getByText('Hoy ya no quedan buenas horas.')).toBeVisible();
  await expect(page.getByText(/Mañana\s*06:00/)).toBeVisible();
});
