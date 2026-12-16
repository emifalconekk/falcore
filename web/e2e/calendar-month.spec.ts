import { expect, test, type Page } from '@playwright/test';
import { mockApi, TODAY } from './fixtures';

async function openCalendar(page: Page, day?: string) {
  await page.clock.setFixedTime(new Date(`${TODAY}T15:00:00Z`));
  await mockApi(page);
  await page.goto(day ? `/calendario?dia=${day}` : '/calendario');
}
const grid = (page: Page) => page.getByRole('grid', { name: /Mes de/ });

test('the month is the title, with the year below, and ‹ Hoy › move between months', async ({ page }) => {
  await openCalendar(page);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Marzo');
  await expect(page.locator('main header')).toContainText('2030');
  await page.getByRole('button', { name: 'Mes siguiente' }).click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Abril');
  await page.getByRole('button', { name: 'Hoy' }).click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Marzo');
  await page.getByRole('button', { name: 'Mes anterior' }).click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Febrero');
});

test('swiping the month goes to the next or the previous one', async ({ page }) => {
  await openCalendar(page);
  const box = (await grid(page).boundingBox())!;
  const y = box.y + box.height / 2;
  await page.mouse.move(box.x + box.width - 20, y);
  await page.mouse.down();
  await page.mouse.move(box.x + 20, y, { steps: 5 });
  await page.mouse.up();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Abril');
  await page.mouse.move(box.x + 20, y);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width - 20, y, { steps: 5 });
  await page.mouse.up();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Marzo');
});

test('each session is a square that reads without a legend, with the km of the day', async ({ page }) => {
  await openCalendar(page);
  await expect(page.getByText('Planificada')).toHaveCount(0);
  const done = page.getByRole('button', { name: /^Lunes 4 mar/ });
  await expect(done).toContainText('✓');
  await expect(done).toContainText('8,2');
  await expect(page.getByRole('button', { name: /^Sábado 2 mar, corrida salteada/ })).toContainText('✕');
  await expect(page.getByRole('button', { name: /^Miércoles 6 mar, corrida planificada/ })).toContainText('C');
  await expect(page.getByRole('button', { name: /^Martes 5 mar, gimnasio hecho/ })).toContainText('✓');
  await expect(page.getByRole('button', { name: /^Martes 12 mar, gimnasio planificado/ })).toContainText('G');
});

test('the month summary: km run, sessions done and gym', async ({ page }) => {
  await openCalendar(page);
  const summary = page.getByRole('group', { name: 'Resumen de marzo' });
  await expect(summary).toContainText('8,2 km');
  await expect(summary).toContainText('1 de 3');
  await expect(summary).toContainText('1 de 2');
});

test('a run to do opens its sheet: detail, watch, treadmill, move and chat', async ({ page }) => {
  await openCalendar(page);
  await page.getByRole('button', { name: 'Running: 5 × 3 min a ritmo 5K' }).click();
  const sheet = page.getByRole('dialog', { name: '5 × 3 min a ritmo 5K' });
  await expect(sheet.getByRole('button', { name: 'Mandar al reloj' })).toBeVisible();
  await expect(sheet.getByRole('tab', { name: 'Cinta' })).toBeVisible();
  await expect(sheet.getByRole('button', { name: 'Chatear sobre esto' })).toBeVisible();
  await sheet.getByRole('button', { name: 'Mover a otro día' }).click();
  await expect(page.getByRole('dialog', { name: 'Mover a otro día' })).toBeVisible();
});

test('a gym day to do opens the routine with the last weight used and the last time', async ({ page }) => {
  await openCalendar(page, '2030-03-12');
  await page.getByRole('button', { name: 'Gimnasio: Pierna' }).click();
  const sheet = page.getByRole('dialog', { name: 'Pierna · por hacer' });
  await expect(sheet.getByRole('row', { name: /Sentadilla/ })).toContainText('65 kg');
  await expect(sheet.getByRole('row', { name: /Curl femoral/ })).toContainText('40 kg');
  await expect(sheet).toContainText('Última vez: 5 mar');
});

test('a gym day done opens the real session with every set', async ({ page }) => {
  await openCalendar(page, '2030-03-05');
  await page.getByRole('button', { name: 'Gimnasio: Pierna' }).click();
  const sheet = page.getByRole('dialog', { name: /^Pierna · 5 mar/ });
  await expect(sheet).toContainText('Sentadilla');
  await expect(sheet).toContainText('récord');
});
