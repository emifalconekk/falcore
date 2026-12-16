import { expect, test, type Page } from '@playwright/test';
import { mockApi, TODAY } from './fixtures';

/** A real finger drag (touch events), not a mouse: iOS decides scroll versus drag from these. */
async function fingerDrag(page: Page, x: number, fromY: number, toY: number) {
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y: fromY }] });
  for (let i = 1; i <= 12; i++) await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x, y: fromY + ((toY - fromY) * i) / 12 }] });
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
}

test('pulling the content down from its top closes the sheet, as on iOS', async ({ page }) => {
  await page.clock.setFixedTime(new Date(`${TODAY}T15:00:00Z`));
  await mockApi(page);
  await page.goto('/');
  await page.getByRole('button', { name: 'Sueño', exact: true }).click();
  const sheet = page.getByRole('dialog', { name: 'Sueño de anoche' });
  await expect(sheet).toBeVisible();
  await sheet.evaluate((el) => Promise.all(el.getAnimations().map((a) => a.finished)));
  const content = (await page.locator('.sheet-body').boundingBox())!;
  await fingerDrag(page, content.x + content.width / 2, content.y + 60, content.y + 300);
  await expect(sheet).toBeHidden();
});

async function openSheet(page: Page, card: string, title: string) {
  await page.clock.setFixedTime(new Date(`${TODAY}T15:00:00Z`));
  await mockApi(page);
  await page.goto('/');
  await page.getByRole('button', { name: card, exact: true }).click();
  const sheet = page.getByRole('dialog', { name: title });
  await expect(sheet).toBeVisible();
  await sheet.evaluate((el) => Promise.all(el.getAnimations().map((a) => a.finished)));
  return sheet;
}

/** Whether the page would let iOS scroll for a finger moving down over `selector`: a cancelled touchmove means no. */
function fingerMoveIsCancelled(page: Page, selector: string) {
  return page.evaluate((sel) => {
    const target = document.querySelector(sel)!;
    const box = target.getBoundingClientRect();
    const at = (y: number) => new Touch({ identifier: 1, target, clientX: box.left + 10, clientY: y });
    const fire = (type: string, y: number) => {
      const touches = type === 'touchend' ? [] : [at(y)];
      const event = new TouchEvent(type, { touches, targetTouches: touches, changedTouches: [at(y)], bubbles: true, cancelable: true });
      target.dispatchEvent(event);
      return event.defaultPrevented;
    };
    fire('touchstart', box.top + 10);
    const cancelled = fire('touchmove', box.top + 40);
    fire('touchend', box.top + 40);
    return cancelled;
  }, selector);
}

test('the sheet hides the screen behind it', async ({ page }) => {
  const sheet = await openSheet(page, 'HRV', 'HRV de hoy');
  const background = await sheet.evaluate((el) => getComputedStyle(el).backgroundColor);
  expect(background).toMatch(/^rgb\(/);
});

test('with a sheet open, the screen behind does not move under the finger', async ({ page }) => {
  await openSheet(page, 'HRV', 'HRV de hoy');
  expect(await fingerMoveIsCancelled(page, '.shade')).toBe(true);
  expect(await fingerMoveIsCancelled(page, '.sheet-head')).toBe(true);
});

test('the content scrolls itself, not the page, and only while it has somewhere to go', async ({ page }) => {
  await openSheet(page, 'HRV', 'HRV de hoy');
  await page.getByTestId('sheet-grab').click(); // full height
  await page.locator('.sheet-body').evaluate((el) => (el.scrollTop = 80));
  expect(await fingerMoveIsCancelled(page, '.sheet-body .reading')).toBe(false);
});

test('from full height, pulling the content down from its top goes back to half height', async ({ page }) => {
  const sheet = await openSheet(page, 'HRV', 'HRV de hoy');
  const half = (await sheet.boundingBox())!.height;
  await page.getByTestId('sheet-grab').click();
  await expect.poll(async () => (await sheet.boundingBox())!.height).toBeGreaterThan(half + 100);
  const content = (await page.locator('.sheet-body').boundingBox())!;
  await fingerDrag(page, content.x + content.width / 2, content.y + 40, content.y + 200);
  await expect(sheet).toBeVisible();
  await expect.poll(async () => Math.round((await sheet.boundingBox())!.height)).toBe(Math.round(half));
});

test('the label on the last point of a chart is not cut at the top', async ({ page }) => {
  await openSheet(page, 'FC en reposo', 'FC en reposo de hoy'); // the invented series ends on its highest day
  const chart = page.getByRole('img', { name: /^FC en reposo del último mes: de/ });
  const label = chart.locator('text', { hasText: '79 lpm' });
  const [top, labelTop] = await Promise.all([chart.evaluate((el) => el.getBoundingClientRect().top), label.evaluate((el) => el.getBoundingClientRect().top)]);
  expect(labelTop).toBeGreaterThanOrEqual(top);
});

test('dragging the header up with a finger takes the sheet to full height', async ({ page }) => {
  const sheet = await openSheet(page, 'HRV', 'HRV de hoy');
  const half = (await sheet.boundingBox())!.height;
  const head = (await page.getByTestId('sheet-grab').boundingBox())!;
  await fingerDrag(page, head.x + 60, head.y + 20, head.y - 300);
  await expect.poll(async () => (await sheet.boundingBox())!.height).toBeGreaterThan(half + 100);
});

test('scrolling the content of a half-height sheet scrolls it and never grows the sheet', async ({ page }) => {
  const sheet = await openSheet(page, 'HRV', 'HRV de hoy');
  const half = (await sheet.boundingBox())!.height;
  const content = (await page.locator('.sheet-body').boundingBox())!;
  await fingerDrag(page, content.x + content.width / 2, content.y + content.height - 20, content.y + 30);
  await expect.poll(() => page.locator('.sheet-body').evaluate((el) => el.scrollTop)).toBeGreaterThan(0);
  await page.waitForTimeout(400);
  expect(Math.round((await sheet.boundingBox())!.height)).toBe(Math.round(half));
});
