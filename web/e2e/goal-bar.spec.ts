import { expect, test } from '@playwright/test';
import { mockApi, progress } from './fixtures';

const goal = {
  ...progress.races[0]!, label: '5K < 21:55', targetSec: 1315, predictedSec: 1462, startSec: 1500, bar: 0.205, pace: 'red', reachOn: null, date: '2030-05-01',
};

test('the goal bar measures the improvement done, colored by whether the trend gets there', async ({ page }) => {
  await mockApi(page, { 'GET /progress': () => ({ ...progress, races: [goal] }) });
  await page.goto('/progreso?ver=metas');
  const bar = page.getByRole('img', { name: /21 % de la mejora.*no llega/ });
  await expect(bar).toBeVisible();
  const fill = bar.locator('i');
  const width = await fill.evaluate((el) => el.getBoundingClientRect().width / el.parentElement!.getBoundingClientRect().width);
  expect(width).toBeCloseTo(0.205, 1);
  await expect(fill).toHaveCSS('background-color', 'rgb(255, 69, 58)');
});
