import { expect, test } from '@playwright/test';
import { mockApi, TODAY } from './fixtures';

const at = `${TODAY}T10:00:00Z`;

test('what the coach knows shows by section, and a line can be edited', async ({ page }) => {
  const items = [
    { id: 1, category: 'Comunicación', text: 'Directo, sin elogios.', source: 'emilio', updatedAt: at },
    { id: 2, category: 'Objetivo', text: '10K sub-50 en octubre.', source: 'emilio', updatedAt: at },
    { id: 3, category: 'Objetivo', text: 'Dormir mejor.', source: 'ai', updatedAt: at },
  ];
  const puts: unknown[] = [];
  await page.clock.setFixedTime(new Date(`${TODAY}T15:00:00Z`));
  await mockApi(page, {
    'GET /memory': () => items,
    'PUT /memory/2': (_route, body) => {
      puts.push(body);
      items[1] = { ...items[1]!, text: (body as { text: string }).text };
      return items[1];
    },
  });
  await page.goto('/ajustes/memoria');
  await expect(page.getByRole('heading', { name: 'Objetivo' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Comunicación' })).toBeVisible();

  await page.getByRole('button', { name: 'Editar: 10K sub-50 en octubre.' }).click();
  const field = page.getByRole('textbox', { name: 'Editar recuerdo' });
  await expect(field).toHaveValue('10K sub-50 en octubre.');
  await field.fill('10K sub-48 en octubre.');
  await page.getByRole('button', { name: 'Guardar' }).click();
  await expect.poll(() => puts).toEqual([{ text: '10K sub-48 en octubre.' }]);
  await expect(page.getByText('10K sub-48 en octubre.')).toBeVisible();
});
