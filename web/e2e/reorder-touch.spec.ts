import { expect, test, type Page } from '@playwright/test';
import { mockApi, TODAY } from './fixtures';

const card = (page: Page, key: string) => page.locator(`[data-card="${key}"]`);

test('on iOS, a held card follows the finger to its new place', async ({ page }) => {
  // iOS Safari cancels a touch's pointer events as soon as the finger moves on anything that can scroll,
  // so here touch pointer events never reach the page: only touch events do, as on an iPhone.
  await page.addInitScript(() => {
    for (const type of ['pointerdown', 'pointermove', 'pointerup']) {
      addEventListener(type, (e) => { if ((e as PointerEvent).pointerType === 'touch') e.stopImmediatePropagation(); }, true);
    }
  });
  const puts: unknown[] = [];
  await page.clock.setFixedTime(new Date(`${TODAY}T15:00:00Z`));
  await mockApi(page, { 'PUT /settings/today-cards': (_r, body) => { puts.push(body); return { ok: true }; } });
  await page.goto('/');
  await page.getByRole('button', { name: 'Editar Hoy' }).click();
  await card(page, 'calories').scrollIntoViewIfNeeded();
  const from = (await card(page, 'calories').boundingBox())!;
  const to = (await card(page, 'gym').boundingBox())!;
  const cdp = await page.context().newCDPSession(page);
  const x = from.x + from.width / 2, y = from.y + 30, tx = to.x + to.width / 2, ty = to.y + to.height / 2;
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] });
  await page.waitForTimeout(250);
  for (let i = 1; i <= 15; i++) {
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: x + ((tx - x) * i) / 15, y: y + ((ty - y) * i) / 15 }] });
    await page.waitForTimeout(16);
  }
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await expect.poll(() => puts.at(-1)).toEqual({ cards: ['run', 'vdot', 'sueno', 'battery', 'hrv', 'fc', 'calories', 'gym'] });
});
