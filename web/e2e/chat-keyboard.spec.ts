import { expect, test, type Page } from '@playwright/test';
import { mockApi } from './fixtures';

// Desktop browsers have no on-screen keyboard, so the test moves the visible area the way iOS does.
type FakeView = EventTarget & { height: number; offsetTop: number };

const chat = (count: number) => ({
  id: 't7', title: 'Umbral', coach: { state: 'ok', resetsOn: null },
  messages: Array.from({ length: count }, (_, i) => ({ id: i + 1, role: i % 2 ? 'assistant' : 'user', text: `Mensaje ${i + 1} para leer.`, parts: [{ kind: 'text', text: `Mensaje ${i + 1} para leer.` }], at: '' })),
});

const KEYBOARD = 360;

async function openChat(page: Page, count: number) {
  await page.addInitScript(() => {
    const view = Object.assign(new EventTarget(), { height: window.innerHeight, offsetTop: 0 });
    Object.defineProperty(window, 'visualViewport', { value: view });
  });
  await mockApi(page, { 'GET /threads/t7': () => chat(count) });
  await page.goto('/chat/t7');
  await expect(page.getByText(`Mensaje ${count} para leer.`)).toBeVisible();
}

const keyboard = (page: Page, covered: number, pushed = 0) => page.evaluate(([covered, pushed]) => {
  const view = window.visualViewport as unknown as FakeView;
  view.height = document.documentElement.clientHeight - covered!;
  view.offsetTop = pushed!;
  view.dispatchEvent(new Event('resize'));
}, [covered, pushed]);

for (const [name, count, pushed] of [['a short chat', 2, 0], ['a long chat', 24, 0], ['a page iOS pushed up', 24, 120]] as const) {
  test(`with the keyboard open, ${name} keeps its title on top and the box right above the keys`, async ({ page }) => {
    await openChat(page, count);
    const visible = page.viewportSize()!.height - KEYBOARD;
    await keyboard(page, KEYBOARD, pushed);
    await expect(page.getByRole('navigation', { name: 'Secciones' })).toBeHidden();
    const title = (await page.getByRole('heading', { name: 'Umbral' }).boundingBox())!;
    expect(title.y).toBeGreaterThanOrEqual(pushed);
    expect(title.y).toBeLessThan(pushed + 120);
    const composer = (await page.locator('.composer').boundingBox())!;
    const gap = pushed + visible - (composer.y + composer.height);
    expect(gap).toBeGreaterThanOrEqual(4);
    expect(gap).toBeLessThanOrEqual(16);
    const last = (await page.getByText(`Mensaje ${count} para leer.`).boundingBox())!;
    expect(last.y + last.height).toBeLessThanOrEqual(composer.y);
    await page.screenshot({ path: `test-results/keyboard-${count}-${pushed}.png` });
  });
}

test('closing the keyboard brings the tab bar back and leaves the chat at its end', async ({ page }) => {
  await openChat(page, 24);
  const composer = page.locator('.composer');
  const before = (await composer.boundingBox())!;
  await keyboard(page, KEYBOARD);
  await expect(page.getByRole('navigation', { name: 'Secciones' })).toBeHidden();
  await keyboard(page, 0);
  await expect(page.getByRole('navigation', { name: 'Secciones' })).toBeVisible();
  await expect(page.getByText('Mensaje 24 para leer.')).toBeInViewport();
  expect((await composer.boundingBox())!.y).toBeCloseTo(before.y, 0);
});

test('leaving the chat with the keyboard open does not take the tab bar away', async ({ page }) => {
  await openChat(page, 2);
  await keyboard(page, KEYBOARD);
  await page.getByRole('button', { name: 'Atrás' }).click();
  await expect(page.getByRole('navigation', { name: 'Secciones' })).toBeVisible();
});

test('follows the page when iOS pushes it after the keyboard opened, without saying so', async ({ page }) => {
  const pushed = 340;
  await openChat(page, 24);
  await keyboard(page, KEYBOARD);
  await expect(page.getByRole('navigation', { name: 'Secciones' })).toBeHidden();
  await page.evaluate((top) => { (window.visualViewport as unknown as FakeView).offsetTop = top; }, pushed);
  const visibleEnd = pushed + page.viewportSize()!.height - KEYBOARD;
  const gap = async () => {
    const composer = (await page.locator('.composer').boundingBox())!;
    return visibleEnd - (composer.y + composer.height);
  };
  await expect.poll(gap).toBeLessThanOrEqual(16);
  expect(await gap()).toBeGreaterThanOrEqual(4);
  expect((await page.getByRole('heading', { name: 'Umbral' }).boundingBox())!.y).toBeGreaterThanOrEqual(pushed);
});

/** Writes on the page how the chat box was last focused from the app. */
const watchFocus = (page: Page) => page.addInitScript(() => {
  const focus = HTMLElement.prototype.focus;
  HTMLElement.prototype.focus = function (options) {
    if (this.tagName === 'TEXTAREA') document.documentElement.dataset.focused = JSON.stringify(options ?? {});
    focus.call(this, options);
  };
});

// When iOS focuses the box itself, it first moves the whole page up to show it, and on a real iPhone it can stay there (#290).
test('tapping the box puts the cursor in it and asks the browser not to move the page', async ({ page }) => {
  await watchFocus(page);
  await openChat(page, 24);
  const box = page.getByRole('textbox', { name: 'Mensaje' });
  await box.tap();
  await expect(box).toBeFocused();
  await expect(page.locator('html')).toHaveAttribute('data-focused', '{"preventScroll":true}');
  await page.keyboard.type('hola');
  await expect(box).toHaveValue('hola');
});

test('with the cursor in the box, a tap still places it inside the text', async ({ page }) => {
  await openChat(page, 24);
  const box = page.getByRole('textbox', { name: 'Mensaje' });
  await box.tap();
  await page.keyboard.type('hola');
  await box.tap({ position: { x: 14, y: 22 } });
  await page.keyboard.type('X');
  await expect(box).toHaveValue('Xhola');
});

test('in an empty chat, whose box starts with the cursor in it, a tap does not let the page move either', async ({ page }) => {
  await watchFocus(page);
  await mockApi(page);
  await page.goto('/chat/nueva');
  const box = page.getByRole('textbox', { name: 'Mensaje' });
  await expect(box).toBeFocused();
  await page.evaluate(() => { delete document.documentElement.dataset.focused; });
  await box.tap();
  await expect(page.locator('html')).toHaveAttribute('data-focused', '{"preventScroll":true}');
});
