import { expect, test } from '@playwright/test';
import { mockApi, TODAY } from './fixtures';

const at = `${TODAY}T10:00:00Z`;
const items = [
  { id: 1, category: 'Comunicación', text: 'Directo, sin elogios.', source: 'emilio', updatedAt: at },
  { id: 2, category: 'Objetivo', text: '10K sub-50 en octubre.', source: 'emilio', updatedAt: at },
];

test('Ajustes shows only a row for what the coach knows, and it opens its own screen', async ({ page }) => {
  await mockApi(page, { 'GET /memory': () => items });
  await page.goto('/ajustes');
  await expect(page.getByText('Directo, sin elogios.')).toHaveCount(0);
  const row = page.getByRole('link', { name: /Lo que el coach sabe de vos/ });
  await expect(row).toContainText('2 datos');
  await row.click();
  await expect(page).toHaveURL(/\/ajustes\/memoria$/);
  await expect(page.getByRole('heading', { name: 'Objetivo' })).toBeVisible();
  await expect(page.getByText('Directo, sin elogios.')).toBeVisible();
  await expect(page.getByRole('navigation').getByRole('link', { name: 'Hoy', exact: true })).toHaveClass(/on/);
});
