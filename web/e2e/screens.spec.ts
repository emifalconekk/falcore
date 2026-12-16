import { expect, test } from '@playwright/test';
import { mockApi, TODAY } from './fixtures';

test.beforeEach(async ({ page }) => {
  await page.clock.setFixedTime(new Date(`${TODAY}T15:00:00Z`));
});

test('Today shows the run in both versions, the VDOT gauge and the goal mark', async ({ page }) => {
  await mockApi(page);
  await page.goto('/');
  await expect(page.getByText('5 × 3 min a ritmo 5K')).toBeVisible();
  await expect(page.getByText('5 × (3\' 4:20–4:30/km + 2\' recuperación)')).toBeVisible();
  await page.getByRole('tab', { name: 'Cinta' }).click();
  await expect(page.getByText('5 × (3\' FC 170–180 + 2\' recuperación)')).toBeVisible();
  await expect(page.getByText('▍44,6 → 5K sub-22')).toBeVisible();
  await expect(page.getByText('Armame una caminata suave')).toHaveCount(0);
});

test('Today keeps the last data when the API is down', async ({ page }) => {
  await mockApi(page);
  await page.goto('/');
  await expect(page.getByText('5 × 3 min a ritmo 5K')).toBeVisible();
  await page.unroute('**/api/**');
  await page.route('**/api/**', (route) => route.abort());
  await page.reload();
  await expect(page.getByText('5 × 3 min a ritmo 5K')).toBeVisible();
});

test('moving a run shows the reason when the day is not allowed', async ({ page }) => {
  await mockApi(page, {
    'PUT /plan/sessions/s1/date': (route) => route.fulfill({ status: 409, json: { error: 'not_allowed', reason: 'Ese día ya tenés pierna.' } }),
  });
  await page.goto('/calendario');
  await page.getByRole('button', { name: /^Running: / }).click();
  await page.getByRole('button', { name: 'Mover a otro día' }).click();
  await page.getByRole('dialog', { name: 'Mover a otro día' }).getByRole('button').first().click();
  await expect(page.getByRole('status')).toHaveText('Ese día ya tenés pierna.');
});

test('moving a run to an allowed day offers undo', async ({ page }) => {
  await mockApi(page, { 'PUT /plan/sessions/s1/date': () => ({ ok: true }) });
  await page.goto('/calendario');
  await page.getByRole('button', { name: /^Running: / }).click();
  await page.getByRole('button', { name: 'Mover a otro día' }).click();
  await page.getByRole('dialog', { name: 'Mover a otro día' }).getByRole('button').first().click();
  await expect(page.getByRole('status')).toContainText('Movida');
  await expect(page.getByRole('button', { name: 'Deshacer' })).toBeVisible();
});

test('a new chat sends a message and shows the reply', async ({ page }) => {
  await mockApi(page);
  await page.goto('/chat');
  await page.getByRole('link', { name: 'Nueva charla' }).click();
  await page.getByRole('textbox', { name: 'Mensaje' }).fill('¿Corro hoy?');
  await page.getByRole('button', { name: 'Enviar' }).click();
  await expect(page).toHaveURL(/\/chat\/t1$/);
  await expect(page.getByText('Dale, vamos con eso.')).toBeVisible();
});

test('a goal needs a valid time before it is sent', async ({ page }) => {
  let posted = false;
  await mockApi(page, { 'POST /goals': () => { posted = true; return { id: 2 }; } });
  await page.goto('/ajustes/metas');
  await page.getByRole('textbox', { name: 'Tiempo objetivo' }).fill('rápido');
  await page.getByRole('button', { name: 'Agregar meta' }).click();
  await expect(page.getByRole('alert')).toBeVisible();
  expect(posted).toBe(false);
});

test('a signed-out device asks for the code and then opens Today', async ({ page }) => {
  let signedIn = false;
  await mockApi(page, {
    'GET /auth/me': () => ({ signedIn }),
    'POST /auth/login': (route, body) => {
      if ((body as { code: string }).code !== 'codigo-inventado') return route.fulfill({ status: 401, json: { error: 'wrong_code' } });
      signedIn = true;
      return { ok: true };
    },
  });
  await page.goto('/');
  await page.getByLabel('Código').fill('otro');
  await page.getByRole('button', { name: 'Entrar' }).click();
  await expect(page.getByRole('alert')).toHaveText('Código incorrecto.');
  await page.getByLabel('Código').fill('codigo-inventado');
  await page.getByRole('button', { name: 'Entrar' }).click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Hoy');
});
