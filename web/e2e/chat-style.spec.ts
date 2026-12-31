import { expect, test, type Page } from '@playwright/test';
import { mockApi, TODAY } from './fixtures';

const long = {
  id: 't7', title: 'Series 6×800', coach: { state: 'ok', resetsOn: null },
  messages: Array.from({ length: 24 }, (_, i) => ({ id: i + 1, role: i % 2 ? 'assistant' : 'user', text: `Mensaje ${i + 1} con algo de texto para leer.`, parts: [{ kind: 'text', text: `Mensaje ${i + 1} con algo de texto para leer.` }], at: '' })),
};

async function openNew(page: Page, sent: string[] = []) {
  await page.clock.setFixedTime(new Date(`${TODAY}T15:00:00Z`));
  await mockApi(page, {
    'GET /threads/t1': () => ({ id: 't1', title: 'Charla nueva', messages: [], coach: { state: 'ok', resetsOn: null } }),
    'POST /threads/t1/messages': (_route, body) => { sent.push((body as { text: string }).text); return new Promise(() => undefined); },
  });
  await page.goto('/chat/nueva');
  await expect(page.getByRole('heading', { name: 'Charla nueva' })).toBeVisible();
}

test('the title stays pinned at the top after scrolling a long chat', async ({ page }) => {
  await mockApi(page, { 'GET /threads/t7': () => long });
  await page.goto('/chat/t7');
  await expect(page.getByText('Mensaje 24 con algo')).toBeVisible();
  await page.mouse.wheel(0, -4000);
  await page.mouse.wheel(0, 1500);
  const title = page.getByRole('heading', { name: 'Series 6×800' });
  await expect(title).toBeInViewport();
  const box = (await title.boundingBox())!;
  expect(box.y).toBeGreaterThanOrEqual(0);
  expect(box.y).toBeLessThan(120);
});

test('message text reads at 17 px, the coach at 20 in its own type, and the box says "Escribí", never "dictá"', async ({ page }) => {
  await mockApi(page, { 'GET /threads/t7': () => long });
  await page.goto('/chat/t7');
  await expect(page.locator('.bub.me').first()).toHaveCSS('font-size', '17px');
  await expect(page.locator('.bub.bot p').first()).toHaveCSS('font-size', '20px');
  await expect(page.locator('.bub.bot p').first()).toHaveCSS('font-family', /serif/);
  await expect(page.getByLabel('Mensaje')).toHaveAttribute('placeholder', 'Escribí');
});

test('the send button has room: 44 px and apart from the box', async ({ page }) => {
  await openNew(page);
  const send = (await page.getByRole('button', { name: 'Enviar' }).boundingBox())!;
  const box = (await page.getByLabel('Mensaje').boundingBox())!;
  expect(send.width).toBeGreaterThanOrEqual(44);
  expect(send.height).toBeGreaterThanOrEqual(44);
  expect(send.x).toBeGreaterThanOrEqual(box.x + box.width + 6);
  expect(Math.abs(send.y + send.height / 2 - (box.y + box.height / 2))).toBeLessThanOrEqual(2);
});

test('in a new chat the box sits on the tab bar and is at least 44 px tall', async ({ page }) => {
  await openNew(page);
  const box = (await page.getByLabel('Mensaje').boundingBox())!;
  const tabs = (await page.getByRole('navigation').last().boundingBox())!;
  expect(box.height).toBeGreaterThanOrEqual(44);
  expect(tabs.y - (box.y + box.height)).toBeLessThan(40);
  expect(tabs.y - (box.y + box.height)).toBeGreaterThanOrEqual(0);
});

test('a new chat suggests questions, and tapping one sends it', async ({ page }) => {
  const sent: string[] = [];
  await openNew(page, sent);
  const suggestions = page.getByRole('button', { name: /^¿/ });
  expect(await suggestions.count()).toBeGreaterThanOrEqual(3);
  expect(await suggestions.count()).toBeLessThanOrEqual(4);
  const first = (await suggestions.first().textContent())!;
  await suggestions.first().click();
  await expect.poll(() => sent).toEqual([first]);
});
