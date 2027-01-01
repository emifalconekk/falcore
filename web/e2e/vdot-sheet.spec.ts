import { expect, test } from '@playwright/test';
import { mockApi, progress, today } from './fixtures';

async function openVdot(page: import('@playwright/test').Page, running: object) {
  await mockApi(page, { 'GET /progress': () => ({ ...progress, running: { ...progress.running, ...running } }) });
  await page.goto('/progreso');
  await page.getByRole('button', { name: 'VDOT', exact: true }).click();
  return page.getByRole('dialog', { name: 'Tu VDOT hoy' });
}

test('the VDOT sheet says which runs count', async ({ page }) => {
  const sheet = await openVdot(page, { vdotStale: false, vdotFrom: '2030-03-02' });
  await expect(sheet).toContainText('Manda tu último test o carrera en la calle');
  await expect(sheet.getByRole('status')).toHaveCount(0);
});

test('the VDOT sheet warns when the value is old', async ({ page }) => {
  const sheet = await openVdot(page, { vdotStale: true, vdotFrom: '2030-01-05' });
  await expect(sheet.getByRole('status')).toContainText('Dato viejo: viene de tu corrida del');
});

test('the predictions show from the fastest to the proven time, in the card and in the sheet', async ({ page }) => {
  const sheet = await openVdot(page, {
    vdotStale: false, vdotFrom: '2030-03-02', vdotRange: { low: 38.3, high: 41.7, estimated: true }, predictions: [{ label: '5K', seconds: 1440, fast: 1397, slow: 1500 }],
  });
  await expect(sheet).toContainText('Es una estimación de tus sesiones fuertes');
  await expect(sheet).toContainText(/5K23:1\d a 2[45]:\d\d/);
  await page.goto('/progreso');
  await expect(page.getByRole('button', { name: 'Predicciones · VDOT', exact: true })).toContainText('23:17 a 25:00');
});

test('Today shows the 5K as a range, on one line of the phone', async ({ page }) => {
  await mockApi(page, { 'GET /today': () => ({ ...today, widgets: { ...today.widgets, vdotRange: { low: 38.3, high: 41.7, estimated: true } } }) });
  await page.goto('/');
  const card = page.getByRole('button', { name: 'VDOT', exact: true });
  await expect(card).toContainText('5K hoy, estimado');
  await expect(card).toContainText(/23:1\d a 2[45]:\d\d/);
  expect(await card.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true);
  await card.screenshot({ path: test.info().outputPath('vdot-card.png') });
});

test('opened from Today, the sheet says the same as the card even if Progress does not answer', async ({ page }) => {
  await mockApi(page, {
    'GET /today': () => ({ ...today, widgets: { ...today.widgets, vdotRange: { low: 38.3, high: 41.7, estimated: true } } }),
    'GET /progress': () => new Promise(() => undefined),
  });
  await page.goto('/');
  await page.getByRole('button', { name: 'VDOT', exact: true }).click();
  const sheet = page.getByRole('dialog');
  await expect(sheet).toContainText(/5K23:1\d a 2[45]:\d\d/);
  await expect(sheet).toContainText('Es una estimación');
});

test('a copy saved without the range does not say where the number comes from', async ({ page }) => {
  const sheet = await openVdot(page, { vdotRange: undefined });
  await expect(sheet).toContainText('Lo que podrías correr hoy');
  await expect(sheet).not.toContainText('Sale de tu último test');
});
