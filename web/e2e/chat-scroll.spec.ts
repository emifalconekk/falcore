import { expect, test } from '@playwright/test';
import { mockApi } from './fixtures';

const chat = (count: number) => ({
  id: 't7', title: 'Umbral', coach: { state: 'ok', resetsOn: null },
  messages: Array.from({ length: count }, (_, i) => ({ id: i + 1, role: i % 2 ? 'assistant' : 'user', text: `Mensaje ${i + 1} para leer.`, parts: [{ kind: 'text', text: `Mensaje ${i + 1} para leer.` }], at: '' })),
});

// iOS scrolls the page to show the box as the keyboard opens. When the chat was a long page, that left it shifted up (#250).
test('a long chat scrolls its messages, never the page', async ({ page }) => {
  await mockApi(page, { 'GET /threads/t7': () => chat(40) });
  await page.goto('/chat/t7');
  const title = page.getByRole('heading', { name: 'Umbral' });
  const box = page.getByRole('textbox', { name: 'Mensaje' });
  await expect(page.getByText('Mensaje 40 para leer.')).toBeInViewport();
  const at = async () => [(await title.boundingBox())!.y, (await box.boundingBox())!.y];
  const before = await at();
  const pageRoom = () => page.evaluate(() => document.documentElement.scrollHeight - document.documentElement.clientHeight);
  expect(await pageRoom()).toBe(0);

  await page.mouse.move(195, 400);
  await page.mouse.wheel(0, -20_000);
  await expect(page.getByText('Mensaje 1 para leer.')).toBeInViewport();
  expect(await at()).toEqual(before);
  await page.mouse.wheel(0, 20_000);
  await expect(page.getByText('Mensaje 40 para leer.')).toBeInViewport();
  const last = (await page.getByText('Mensaje 40 para leer.').boundingBox())!;
  const composer = (await page.locator('.composer').boundingBox())!;
  expect(last.y + last.height).toBeLessThanOrEqual(composer.y);
  expect(await at()).toEqual(before);
});
