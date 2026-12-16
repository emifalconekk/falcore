import { expect, test } from '@playwright/test';
import { mockApi, sleep, TODAY } from './fixtures';

test.beforeEach(async ({ page }) => {
  await page.clock.setFixedTime(new Date(`${TODAY}T15:00:00Z`));
});

test('Settings lists race goals and sleep goals, one under the other', async ({ page }) => {
  await mockApi(page);
  await page.goto('/ajustes');
  const links = page.getByRole('link', { name: /^Metas de/ });
  await expect(links).toHaveText([/Metas de carrera/, /Metas de sueño/]);
  await links.nth(0).click();
  await expect(page.getByRole('heading', { name: 'Metas de carrera' })).toBeVisible();
});

test('a sleep goal can be added, changed and deleted', async ({ page }) => {
  let goals: { kind: string; target: string | number }[] = [{ kind: 'wake', target: '08:00' }];
  const sent: unknown[] = [];
  await mockApi(page, {
    'GET /sleep-goals': () => goals,
    'PUT /sleep-goals/wake': (_r, body) => { sent.push(['wake', body]); goals = goals.map((g) => (g.kind === 'wake' ? { kind: 'wake', ...(body as object) } : g)) as typeof goals; return body; },
    'PUT /sleep-goals/hours': (_r, body) => { sent.push(['hours', body]); goals.push({ kind: 'hours', ...(body as { target: number }) }); return body; },
    'DELETE /sleep-goals/wake': () => { goals = goals.filter((g) => g.kind !== 'wake'); return { ok: true }; },
  });
  await page.goto('/ajustes/metas-sueno');
  await expect(page.getByRole('heading', { name: 'Metas de sueño' })).toBeVisible();
  await expect(page.getByText('Levantarte antes de las 08:00')).toBeVisible();

  await page.getByRole('button', { name: 'Cambiar: Levantarte' }).click();
  await page.getByLabel('Levantarte antes de').fill('07:30');
  await page.getByRole('button', { name: 'Guardar' }).click();
  await expect(page.getByText('Levantarte antes de las 07:30')).toBeVisible();

  await page.getByRole('button', { name: 'Poner meta: Horas dormidas' }).click();
  await page.getByLabel('Dormir al menos (horas)').fill('7,5');
  await page.getByRole('button', { name: 'Guardar' }).click();
  await expect(page.getByText('Dormir 7,5 h o más')).toBeVisible();
  expect(sent).toEqual([['wake', { target: '07:30' }], ['hours', { target: 7.5 }]]);

  await page.getByRole('button', { name: 'Borrar meta: Levantarte' }).click();
  await expect(page.getByText('Levantarte antes de las 07:30')).toHaveCount(0);
});

test('the Sleep tab shows how each goal went this week', async ({ page }) => {
  const days = ['2030-02-28', '2030-03-01', '2030-03-02', '2030-03-03', '2030-03-04', '2030-03-05', TODAY];
  const met = [true, true, false, null, true, true, true];
  await mockApi(page, {
    'GET /sleep': () => ({ ...sleep, goals: [{ kind: 'wake', target: '08:00', progress: { week: days.map((date, i) => ({ date, met: met[i] })), met: 5, nights: 6, streak: 3 } }] }),
  });
  await page.goto('/sueno');
  const goal = page.getByRole('group', { name: 'Levantarte antes de las 08:00' });
  await expect(goal).toContainText('5 de 6 noches');
  await expect(goal).toContainText('Racha 3');
  await expect(goal.getByRole('img', { name: /cumplida.*no cumplida.*sin datos/ })).toBeVisible();
});
