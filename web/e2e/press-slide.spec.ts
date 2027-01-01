import { expect, test, type Page } from '@playwright/test';
import { mockApi } from './fixtures';

// iOS keeps a card pressed while the finger slides over it. The mouse holds the press here and the finger's events say what it does.
async function holdCard(page: Page) {
  await mockApi(page);
  await page.goto('/ajustes/widgets');
  const card = page.getByRole('button', { name: 'Copiar Corrida', exact: true });
  await card.hover();
  await page.mouse.down();
  return card;
}

const finger = (page: Page, type: 'touchstart' | 'touchmove' | 'touchend', y: number, on = '.widget-card') => page.evaluate(([type, y, on]) => {
  const target = document.querySelector(on as string)!;
  const touch = new Touch({ identifier: 1, target, clientX: 100, clientY: y as number });
  target.dispatchEvent(new TouchEvent(type as string, { bubbles: true, touches: type === 'touchend' ? [] : [touch], changedTouches: [touch] }));
}, [type, y, on] as const);

test('a card sinks under a finger that stays, and comes back once the finger slides', async ({ page }) => {
  const card = await holdCard(page);
  await finger(page, 'touchstart', 300);
  await finger(page, 'touchmove', 303);
  await expect(card).toHaveCSS('scale', '0.97');
  await finger(page, 'touchmove', 330);
  await expect(card).toHaveCSS('scale', 'none');
});

test('the next tap sinks again', async ({ page }) => {
  const card = await holdCard(page);
  await finger(page, 'touchstart', 300);
  await finger(page, 'touchmove', 340);
  await finger(page, 'touchend', 340);
  await finger(page, 'touchstart', 300);
  await expect(card).toHaveCSS('scale', '0.97');
});

test('a card waits a moment before sinking, so a quick slide never shows it', async ({ page }) => {
  const card = await holdCard(page);
  expect(await card.evaluate((el) => parseFloat(getComputedStyle(el).transitionDelay))).toBeGreaterThan(0);
});

test('a card lets go too when the finger slides over its chart, which keeps the events to itself', async ({ page }) => {
  await mockApi(page);
  await page.goto('/sueno');
  const card = page.getByRole('button', { name: 'Últimos 7 días' });
  await card.hover();
  await page.mouse.down();
  await expect(card).toHaveCSS('scale', '0.98');
  const chart = 'button[aria-label="Últimos 7 días"] svg[aria-label^="Horarios"]';
  await finger(page, 'touchstart', 300, chart);
  await finger(page, 'touchmove', 340, chart);
  await expect(card).toHaveCSS('scale', 'none');
});
