import { expect, test } from '@playwright/test';
import { mockApi } from './fixtures';

const ADVICE = /buen día|hacé|si toca|calidad|entrená|bajá la intensidad|movela|podés hacer/i;

for (const [card, title, reading] of [
  ['HRV', 'HRV de hoy', 'Dentro de tu rango'],
  ['Body Battery', 'Body Battery', 'Buena'],
  ['FC en reposo', 'FC en reposo', 'En tu línea de base'],
  ['Sueño', 'Sueño de anoche', 'Regular'],
] as const) {
  test(`the ${card} sheet describes the number without advising`, async ({ page }) => {
    await mockApi(page);
    await page.goto('/');
    await page.getByRole('button', { name: card, exact: true }).click();
    const sheet = page.getByRole('dialog', { name: new RegExp(`^${title}`) });
    await expect(sheet.getByText(reading, { exact: true }).first()).toBeVisible();
    expect(await sheet.innerText()).not.toMatch(ADVICE);
    await expect(sheet.getByRole('button', { name: /sobre esto/ })).toBeVisible();
  });
}
