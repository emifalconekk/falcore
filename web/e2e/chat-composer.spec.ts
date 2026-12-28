import { expect, test } from '@playwright/test';
import { mockApi } from './fixtures';

const chat = {
  id: 't7', title: 'Umbral', coach: { state: 'ok', resetsOn: null },
  messages: [{ id: 1, role: 'assistant', text: '¿Dale?', parts: [{ kind: 'text', text: '¿Dale?' }], at: '' }],
};

test('the box grows with the text and goes back to one line once it is sent', async ({ page }) => {
  await mockApi(page, { 'GET /threads/t7': () => chat, 'POST /threads/t7/messages': () => ({ ok: true }) });
  await page.goto('/chat/t7');
  const box = page.getByLabel('Mensaje');
  const height = async () => (await box.boundingBox())!.height;
  await expect(box).toBeVisible();
  const oneLine = await height();
  await box.fill('Una un poco más fuerte, que hoy no fui al gimnasio y dormí bien toda la semana');
  expect(await height()).toBeGreaterThan(oneLine + 20);
  await page.getByRole('button', { name: 'Enviar' }).click();
  await expect(box).toHaveValue('');
  expect(await height()).toBe(oneLine);
});
