import { expect, test } from '@playwright/test';
import { mockApi, TODAY } from './fixtures';

test('with the phone storage full, a screen still shows the new data and keeps it for next time', async ({ page }) => {
  await mockApi(page, { 'GET /memory': () => [{ id: 1, category: 'Objetivo', text: '10K sub-50 en octubre.', source: 'emilio', updatedAt: `${TODAY}T10:00:00Z` }] });
  await page.goto('/');
  // Old answers fill the space, as months of calendar days and chats would.
  await page.evaluate(() => {
    localStorage.clear();
    let size = 1_000_000;
    for (let i = 0; size > 0; i++) {
      try { localStorage.setItem(`panel:/old/${i}`, 'x'.repeat(size)); } catch { size = Math.floor(size / 2); }
    }
  });
  await page.goto('/ajustes/memoria');
  await expect(page.getByText('10K sub-50 en octubre.')).toBeVisible();
  await expect.poll(() => page.evaluate(() => localStorage.getItem('panel:/memory'))).not.toBeNull();
});
