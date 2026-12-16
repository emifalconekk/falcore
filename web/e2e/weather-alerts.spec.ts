import { expect, test, type Page } from '@playwright/test';
import { mockApi, today, TODAY } from './fixtures';

async function open(page: Page, path: string, overrides = {}) {
  await page.clock.setFixedTime(new Date(`${TODAY}T15:00:00Z`));
  await mockApi(page, overrides);
  await page.goto(path);
}

test('Today: the alert strip sits on the session, with Pasar a cinta, Mover (only valid days) and chat', async ({ page }) => {
  await open(page, '/');
  const alert = page.getByRole('group', { name: 'Aviso de clima' });
  await expect(alert).toContainText('Calor');
  await alert.getByRole('button', { name: 'Pasar a cinta' }).click();
  await expect(page.getByRole('tab', { name: 'Cinta' })).toHaveAttribute('aria-selected', 'true');
  await expect(alert.getByRole('button', { name: 'Charlar sobre esto' })).toBeVisible();
  await alert.getByRole('button', { name: 'Mover' }).click();
  const move = page.getByRole('dialog', { name: 'Mover a otro día' });
  await expect(move.getByRole('button', { name: /^Mover al/ })).toHaveCount(2);
  await expect(move.getByRole('button', { name: 'Mover al jueves 7 mar' })).toBeVisible();
  await expect(move.getByRole('button', { name: 'Mover al sábado 9 mar' })).toBeVisible();
});

test('Today: once today is done the card shows tomorrow, and with no valid day there is no Mover', async ({ page }) => {
  await open(page, '/', { 'GET /today': () => ({ ...today, upcoming: { ...today.upcoming, day: 'tomorrow', alerts: ['storm', 'rain'], moveOptions: [] } }) });
  await expect(page.getByText('Running · mañana')).toBeVisible();
  const alert = page.getByRole('group', { name: 'Aviso de clima' });
  await expect(alert).toContainText('Tormenta eléctrica');
  await expect(alert).toContainText('Lluvia fuerte');
  await expect(alert.getByRole('button', { name: 'Mover' })).toHaveCount(0);
  await expect(alert.getByRole('button', { name: 'Pasar a cinta' })).toBeVisible();
});

test('the Calendar puts one line icon per cause on the day, and says it in words', async ({ page }) => {
  await open(page, '/calendario');
  await expect(page.getByRole('button', { name: /^Miércoles 6 mar, .*aviso de calor/ }).locator('svg.wx')).toHaveCount(1);
  await expect(page.getByRole('button', { name: /^Jueves 7 mar, aviso de tormenta eléctrica y viento fuerte/ }).locator('svg.wx')).toHaveCount(2);
});

test('the Calendar run sheet shows the alert and moves only to valid days', async ({ page }) => {
  await open(page, '/calendario');
  await page.getByRole('button', { name: 'Running: 5 × 3 min a ritmo 5K' }).click();
  await expect(page.getByRole('dialog').getByRole('group', { name: 'Aviso de clima' })).toContainText('Calor');
  await page.getByRole('dialog').getByRole('button', { name: 'Mover', exact: true }).click();
  await expect(page.getByRole('dialog', { name: 'Mover a otro día' }).getByRole('button', { name: /^Mover al/ })).toHaveCount(1);
});
