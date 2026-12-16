import { expect, test, type Page } from '@playwright/test';
import { mockApi, TODAY } from './fixtures';

const chats = [
  { id: 'a', title: 'Fondo del sábado', updatedAt: `${TODAY}T12:00:00Z`, pinned: false },
  { id: 'b', title: 'Mi HRV', updatedAt: '2030-03-05T12:00:00Z', pinned: false },
];

async function openList(page: Page, log: string[]) {
  page.on('dialog', (dialog) => { log.push(`dialog: ${dialog.message()}`); void dialog.dismiss(); });
  await mockApi(page, {
    'GET /threads': () => chats.map((c) => ({ ...c, kind: 'free', unread: false, preview: null })),
    'GET /threads/b': () => ({ id: 'b', title: 'Mi HRV', coach: { state: 'ok', resetsOn: null }, messages: [
      { id: 1, role: 'user', text: '¿Por qué bajó mi HRV?', parts: [{ kind: 'text', text: '¿Por qué bajó mi HRV?' }], at: '' },
    ] }),
    'DELETE /threads/b': () => { log.push('delete b'); return { ok: true }; },
  });
  await page.goto('/chat');
  await expect(page.getByRole('link', { name: /Mi HRV/ })).toBeVisible();
}

/** Opens the row's delete button the keyboard way (the swipe has its own test). */
async function deleteChat(page: Page) {
  await page.getByRole('button', { name: 'Borrar: Mi HRV' }).dispatchEvent('click');
}

test('deleting a chat asks nothing and can be undone, with its messages', async ({ page }) => {
  const log: string[] = [];
  await openList(page, log);
  await deleteChat(page);
  await expect(page.getByRole('link', { name: /Mi HRV/ })).toHaveCount(0);
  const toast = page.getByRole('status').filter({ hasText: 'Charla borrada' });
  await expect(toast).toBeVisible();
  await toast.getByRole('button', { name: 'Deshacer' }).click();
  await expect(page.getByRole('link', { name: /Mi HRV/ })).toBeVisible();
  await page.waitForTimeout(5500);
  expect(log).toEqual([]);
  await page.getByRole('link', { name: /Mi HRV/ }).click();
  await expect(page.getByText('¿Por qué bajó mi HRV?')).toBeVisible();
});

test('a deleted chat is gone for good once the notice ends', async ({ page }) => {
  const log: string[] = [];
  await openList(page, log);
  await deleteChat(page);
  await expect.poll(() => log, { timeout: 8000 }).toEqual(['delete b']);
});
