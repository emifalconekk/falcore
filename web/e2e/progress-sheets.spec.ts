import { expect, test } from '@playwright/test';
import { mockApi, progress } from './fixtures';

const full = {
  ...progress,
  running: {
    ...progress.running,
    load: [{ date: '2030-03-05', acute: 300, chronic: 280, ratio: 1.07 }, { date: '2030-03-06', acute: 310, chronic: 282, ratio: 1.1 }],
    predictions: [{ label: '5K', seconds: 1440 }, { label: '10K', seconds: 2990 }],
    paces: [{ label: 'Suave', street: '6:10–6:40', treadmill: '9,3 km/h', hr: '130–145' }],
    paceAt145: [{ month: '2030-01', secPerKm: 400 }, { month: '2030-02', secPerKm: 390 }],
    longRunCapKm: 16.5,
  },
};

const CARDS: [string, string, RegExp][] = [
  ['VDOT', 'Tu VDOT hoy', /Lo que podrías correr hoy/],
  ['Ritmo a FC fija · por mes', 'Ritmo a FC fija', /6:30\/km/],
  ['Predicciones · VDOT', 'Predicciones', /VDOT 40,2/],
  ['Ritmos de entrenamiento', 'Ritmos de entrenamiento', /9,3 km\/h/],
  ['Km corridos', 'Km corridos', /16,5 km/],
  ['Carga aguda vs crónica', 'Tu carga de entrenamiento', /En zona/],
];

for (const [card, sheet, inside] of CARDS) {
  test(`Progreso: ${card} opens its sheet, with the chat at the end`, async ({ page }) => {
    await mockApi(page, { 'GET /progress': () => full });
    await page.goto('/progreso');
    await page.getByRole('button', { name: card, exact: true }).click();
    const dialog = page.getByRole('dialog', { name: sheet });
    await expect(dialog).toContainText(inside);
    await expect(dialog.getByRole('button', { name: 'Chatear sobre esto' })).toBeAttached();
  });
}

test('the chat from a Progress sheet starts on that topic', async ({ page }) => {
  await mockApi(page, { 'GET /progress': () => full });
  await page.goto('/progreso');
  await page.getByRole('button', { name: 'Predicciones · VDOT', exact: true }).click();
  // The new chat replaces this address as soon as it starts: listen before tapping.
  const opened = page.waitForURL(/\/chat\/nueva\?pedido=predictions$/);
  await page.getByRole('dialog', { name: 'Predicciones' }).getByRole('button', { name: 'Chatear sobre esto' }).click();
  await opened;
});
