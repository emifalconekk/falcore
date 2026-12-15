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
