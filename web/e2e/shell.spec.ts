import { expect, test } from '@playwright/test';

const TABS = [
  { label: 'Hoy', title: 'Hoy' },
  { label: 'Calendario', title: /^(Enero|Febrero|Marzo|Abril|Mayo|Junio|Julio|Agosto|Setiembre|Octubre|Noviembre|Diciembre)$/ },
  { label: 'Chat', title: 'Charlas' },
  { label: 'Progreso', title: 'Progreso' },
  { label: 'Sueño', title: 'Sueño' },
];

test('each tab opens its screen and is the only one marked current', async ({ page }) => {
  await page.goto('/');
  const nav = page.getByRole('navigation', { name: 'Secciones' });
  for (const tab of TABS) {
    await nav.getByRole('link', { name: tab.label, exact: true }).click();
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(tab.title);
    await expect(nav.locator('[aria-current="page"]')).toHaveCount(1);
    await expect(nav.getByRole('link', { name: tab.label, exact: true })).toHaveAttribute('aria-current', 'page');
  }
});

test('the gear on Today opens Settings, and back returns', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('link', { name: 'Ajustes' }).click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Ajustes');
  await page.getByRole('button', { name: 'Atrás' }).click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Hoy');
});

test('a deep link renders its screen', async ({ page }) => {
  await page.goto('/progreso');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Progreso');
});

test('tabs are at least 44 px and nothing overflows the screen width', async ({ page }) => {
  await page.goto('/');
  for (const link of await page.getByRole('navigation', { name: 'Secciones' }).getByRole('link').all()) {
    const box = await link.boundingBox();
    expect(box!.width).toBeGreaterThanOrEqual(44);
    expect(box!.height).toBeGreaterThanOrEqual(44);
  }
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  expect(overflow).toBeLessThanOrEqual(0);
});
