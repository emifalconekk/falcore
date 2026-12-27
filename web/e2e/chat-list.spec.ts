import { expect, test, type Locator, type Page } from '@playwright/test';
import { mockApi, TODAY } from './fixtures';

// 2030-03-06 is a Wednesday.
const chats = [
  { id: 'a', title: 'Fondo del sábado', updatedAt: `${TODAY}T12:00:00Z`, pinned: false },
  { id: 'b', title: 'Mi HRV', updatedAt: '2030-03-05T12:00:00Z', pinned: false },
  { id: 'c', title: 'Semana de carga', updatedAt: '2030-03-04T12:00:00Z', pinned: false },
  { id: 'd', title: 'Dolor de gemelo', updatedAt: '2030-03-02T12:00:00Z', pinned: false },
  { id: 'e', title: 'Plan de la media', updatedAt: '2030-02-20T12:00:00Z', pinned: false },
];

async function openList(page: Page, log: string[] = []) {
  const list = chats.map((c) => ({ ...c }));
  await page.clock.setFixedTime(new Date(`${TODAY}T15:00:00Z`));
  await mockApi(page, {
    'GET /threads': () => [...list].sort((x, y) => Number(y.pinned) - Number(x.pinned)).map((c) => ({ ...c, kind: 'free', unread: false, preview: null })),
    'PUT /threads/c/pin': (_r, body) => { log.push(`pin c ${JSON.stringify(body)}`); list.find((c) => c.id === 'c')!.pinned = (body as { pinned: boolean }).pinned; return { ok: true }; },
    'DELETE /threads/b': () => { log.push('delete b'); list.splice(list.findIndex((c) => c.id === 'b'), 1); return { ok: true }; },
  });
  await page.goto('/chat');
  await expect(page.getByRole('link', { name: /Fondo del sábado/ })).toBeVisible();
}

/** A horizontal finger slide over a chat row. */
async function swipe(page: Page, row: Locator, dx: number) {
  const box = (await row.boundingBox())!;
  const y = box.y + box.height / 2;
  const x0 = box.x + box.width / 2;
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: x0, y }] });
  for (let i = 1; i <= 8; i++) await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: x0 + (dx * i) / 8, y }] });
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
}

test('chats are grouped by date', async ({ page }) => {
  await openList(page);
  await expect(page.getByRole('heading', { level: 3 })).toHaveText(['Hoy', 'Ayer', 'Esta semana', 'Este mes', 'Anteriores']);
});

test('the magnifier searches by title', async ({ page }) => {
  await openList(page);
  await page.getByRole('button', { name: 'Buscar' }).click();
  await page.getByRole('searchbox', { name: 'Buscar charlas' }).fill('hrv');
  await expect(page.getByRole('link', { name: /Mi HRV/ })).toBeVisible();
  await expect(page.locator('a.act')).toHaveCount(1);
});

test('sliding right pins a chat on top, sliding left offers to delete', async ({ page }) => {
  const log: string[] = [];
  await openList(page, log);
  await swipe(page, page.getByRole('link', { name: /Semana de carga/ }), 140);
  await expect(page.getByRole('heading', { level: 3 }).first()).toHaveText('Fijadas');
  expect(log).toEqual(['pin c {"pinned":true}']);

  await swipe(page, page.getByRole('link', { name: /Mi HRV/ }), -120);
  await page.getByRole('button', { name: 'Borrar: Mi HRV' }).click();
  await expect(page.getByRole('link', { name: /Mi HRV/ })).toHaveCount(0);
  await expect.poll(() => log.slice(1), { timeout: 8000 }).toEqual(['delete b']);
});

test('the search field opens where the magnifier is, with Cancelar on its right that closes it', async ({ page }) => {
  await openList(page);
  const button = (await page.getByRole('button', { name: 'Buscar' }).boundingBox())!;
  await page.getByRole('button', { name: 'Buscar' }).click();
  const field = page.getByRole('searchbox', { name: 'Buscar charlas' });
  await expect(field).toBeFocused();
  const box = (await field.boundingBox())!;
  const middle = box.y + box.height / 2;
  expect(middle).toBeGreaterThan(button.y);
  expect(middle).toBeLessThan(button.y + button.height);
  const cancel = page.getByRole('button', { name: 'Cancelar' });
  const cancelBox = (await cancel.boundingBox())!;
  expect(cancelBox.x).toBeGreaterThan(box.x + box.width);
  expect(cancelBox.height).toBeGreaterThanOrEqual(44);
  await field.fill('hrv');
  await cancel.click();
  await expect(field).toBeHidden();
  await expect(page.locator('a.act')).not.toHaveCount(1);
});

test.describe('late at night in Uruguay', () => {
  test.use({ timezoneId: 'America/Montevideo' });

  test('a chat from tonight shows today\'s date, not tomorrow\'s', async ({ page }) => {
    await page.clock.setFixedTime(new Date('2030-03-07T01:30:00Z'));
    await mockApi(page, { 'GET /threads': () => [{ id: 'n', title: 'Antes de dormir', kind: 'free', updatedAt: '2030-03-07T01:00:00Z', pinned: false, unread: false, preview: null }] });
    await page.goto('/chat');
    await expect(page.getByRole('heading', { level: 3 })).toHaveText(['Hoy']);
    await expect(page.getByRole('link', { name: /Antes de dormir/ })).toContainText('6 mar');
  });
});
