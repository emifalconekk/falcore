import { expect, test, type Page } from '@playwright/test';
import { mockApi } from './fixtures';

async function waitForReply(page: Page) {
  await mockApi(page, { 'POST /threads/t1/messages': () => new Promise(() => undefined) });
  await page.goto('/chat');
  await page.getByLabel('Nueva charla').click();
  await page.getByLabel('Mensaje').fill('¿Cómo vengo?');
  await page.getByRole('button', { name: 'Enviar' }).click();
  return page.getByRole('status', { name: 'El coach está escribiendo' }).locator('.spinner');
}

test('while the coach answers, the loading icon spins', async ({ page }) => {
  const spinner = await waitForReply(page);
  await expect(spinner).toBeVisible();
  await expect(spinner).toHaveCSS('animation-name', 'spin');
  await expect(spinner).toHaveCSS('animation-iteration-count', 'infinite');
});

test('with reduced motion it pulses softly instead of spinning', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  const spinner = await waitForReply(page);
  await expect(spinner).toBeVisible();
  await expect(spinner).toHaveCSS('animation-name', 'pulse');
  await expect(spinner).toHaveCSS('animation-iteration-count', 'infinite');
});
