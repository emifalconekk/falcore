import { expect, test } from '@playwright/test';
import { mockApi, today } from './fixtures';

test('Calorías de hoy: today first (total, resting, active and each activity), the 2 weeks below', async ({ page }) => {
  await mockApi(page, { 'GET /today': () => ({ ...today, calories: { burned: 2300 }, caloriesByActivity: [{ name: 'Rodaje 8K', sport: 'run', kcal: 520 }, { name: 'Push', sport: 'strength', kcal: 180 }] }) });
  await page.goto('/');
  await page.getByRole('button', { name: 'Calorías quemadas', exact: true }).click();
  const sheet = page.getByRole('dialog', { name: 'Calorías de hoy' });
  const body = sheet.locator('.sheet-body');
  await expect(body.locator('.big').first()).toContainText('2.300');
  await expect(body.getByText('En reposo')).toBeVisible();
  await expect(body.getByText('Activas')).toBeVisible();
  const activities = body.getByRole('list', { name: 'Actividades de hoy' }).getByRole('listitem');
  await expect(activities).toHaveText([/Rodaje 8K.*520 kcal/, /Push.*180 kcal/]);
  const weeks = body.getByRole('img', { name: /Calorías de las últimas 2 semanas/ });
  const [listBottom, weeksTop] = await Promise.all([
    activities.last().evaluate((el) => el.getBoundingClientRect().bottom),
    weeks.evaluate((el) => el.getBoundingClientRect().top),
  ]);
  expect(weeksTop).toBeGreaterThan(listBottom);
});
