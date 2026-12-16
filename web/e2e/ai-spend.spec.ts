import { expect, test } from '@playwright/test';
import { mockApi } from './fixtures';

const aiSpend = {
  spentUsd: 2.4, capUsd: 5, cheapFromUsd: 4, projectedUsd: 4.96,
  byDay: [{ date: '2030-03-01', usd: 0.6 }, { date: '2030-03-02', usd: 0 }, { date: '2030-03-03', usd: 1.2 }, { date: '2030-03-04', usd: 0.4 }, { date: '2030-03-05', usd: 0.2 }],
  byKind: { chats: 1.9, analyses: 0.5 },
  topChats: [{ threadId: 't1', title: 'Cómo encarar la larga', usd: 1.1 }, { threadId: 't2', title: 'Dolor de gemelo', usd: 0.5 }],
};

test('the AI spend opens its detail: cap bar, projection, by day, by kind and top chats', async ({ page }) => {
  await mockApi(page, { 'GET /settings/ai': () => aiSpend });
  await page.goto('/ajustes');
  await page.getByRole('button', { name: 'Gasto de IA del mes' }).click();
  const sheet = page.getByRole('dialog', { name: 'Gasto de IA' });
  await expect(sheet.getByRole('meter', { name: 'Gasto contra el tope' })).toHaveAttribute('aria-valuenow', '2.4');
  await expect(sheet).toContainText('US$ 2,40 de 5');
  await expect(sheet).toContainText('US$ 4,96');
  await expect(sheet).toContainText('pasaría al modelo más barato');
  await expect(sheet.getByRole('img', { name: /Gasto por día/ })).toBeVisible();
  await expect(sheet).toContainText('Charlas');
  await expect(sheet).toContainText('US$ 1,90');
  await expect(sheet).toContainText('Análisis automáticos');
  await sheet.getByRole('link', { name: /Cómo encarar la larga/ }).click();
  await expect(page).toHaveURL(/\/chat\/t1$/);
});
