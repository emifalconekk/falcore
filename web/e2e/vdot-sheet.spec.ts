import { expect, test } from '@playwright/test';
import { mockApi, progress } from './fixtures';

async function openVdot(page: import('@playwright/test').Page, running: object) {
  await mockApi(page, { 'GET /progress': () => ({ ...progress, running: { ...progress.running, ...running } }) });
  await page.goto('/progreso');
  await page.getByRole('button', { name: 'VDOT', exact: true }).click();
  return page.getByRole('dialog', { name: 'Tu VDOT hoy' });
}

test('the VDOT sheet says which runs count', async ({ page }) => {
  const sheet = await openVdot(page, { vdotStale: false, vdotFrom: '2030-03-02' });
  await expect(sheet).toContainText('Cuentan las sesiones de calidad, los tests y las carreras de las últimas 6 semanas');
  await expect(sheet.getByRole('status')).toHaveCount(0);
});

test('the VDOT sheet warns when the value is old', async ({ page }) => {
  const sheet = await openVdot(page, { vdotStale: true, vdotFrom: '2030-01-05' });
  await expect(sheet.getByRole('status')).toContainText('Dato viejo: viene de tu sesión del');
});
