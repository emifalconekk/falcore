import { expect, test, type Page } from '@playwright/test';
import { EVERY_CARD } from './full-fixtures';
import { mockApi, today } from './fixtures';

const withCards = (cards: string[]) => ({ 'GET /settings': () => ({ aiUsdThisMonth: 0, aiConfigured: true, todayCards: cards }) });
const cell = (page: Page, card: string) => page.locator(`.cell[data-card="${card}"]`);

test('a half card left alone takes the whole row, with no gap beside it', async ({ page }) => {
  await mockApi(page, withCards(['sueno', 'battery', 'load', 'week', 'weight']));
  await page.goto('/');
  const grid = (await page.locator('.cards').boundingBox())!;
  // Cards grow in when they appear: wait until they settle before measuring.
  for (const card of ['load', 'weight']) {
    await expect.poll(async () => Math.round((await cell(page, card).boundingBox())!.width)).toBe(Math.round(grid.width));
  }
  const pair = [(await cell(page, 'sueno').boundingBox())!, (await cell(page, 'battery').boundingBox())!];
  expect(pair[0]!.width).toBeLessThan(grid.width / 2 + 1);
});

test('in each pair, titles and main values sit at the same height', async ({ page }) => {
  await mockApi(page, withCards(['sueno', 'battery', 'hrv', 'fc']));
  await page.goto('/');
  for (const [a, b] of [['sueno', 'battery'], ['hrv', 'fc']] as const) {
    for (const part of ['.lab', '.tile-main']) {
      const top = async (card: string) => (await cell(page, card).locator(part).first().boundingBox())!.y;
      expect(Math.abs((await top(a)) - (await top(b)))).toBeLessThan(1);
    }
  }
});

test('every card that opens a sheet has the arrow, and the others do not', async ({ page }) => {
  await mockApi(page, withCards(['run', 'vdot', 'sueno', 'battery', 'hrv', 'fc', 'gym', 'calories', 'week', 'load', 'steps']));
  await page.goto('/');
  const cards = page.locator('.cell-body > .card');
  await expect(cards.first()).toBeVisible();
  for (const card of await cards.all()) {
    const opens = await card.evaluate((el) => el.matches('button[aria-haspopup="dialog"]') || !!el.querySelector(':scope > button[aria-haspopup="dialog"]'));
    await expect(card.locator('use[href="#i-chev"]')).toHaveCount(opens ? 1 : 0);
  }
});

test('Semana counts a run outside the plan apart', async ({ page }) => {
  const week = [
    { date: '2030-03-04', kind: 'easy', status: 'missed', km: 0 }, { date: '2030-03-05', kind: null, status: null, km: 5.4 },
    { date: '2030-03-06', kind: 'quality', status: 'planned', km: 0 }, { date: '2030-03-07', kind: null, status: null, km: 0 },
    { date: '2030-03-08', kind: 'easy', status: 'planned', km: 0 }, { date: '2030-03-09', kind: null, status: null, km: 0 },
    { date: '2030-03-10', kind: 'long', status: 'planned', km: 0 },
  ];
  await mockApi(page, { ...withCards(['week']), 'GET /today': () => ({ ...today, week }) });
  await page.goto('/');
  await expect(cell(page, 'week')).toContainText('0 de 4 del plan · 1 extra');
});

test('Hoy opens at the top even when the saved cards arrive after the data', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await mockApi(page, {
    'GET /settings': async () => {
      await new Promise((done) => setTimeout(done, 300));
      return { aiUsdThisMonth: 0, aiConfigured: true, todayCards: EVERY_CARD };
    },
  });
  await page.goto('/');
  await expect(page.locator('[data-card="weight"]')).toBeAttached();
  await page.waitForTimeout(200);
  expect(await page.evaluate(() => window.scrollY)).toBe(0);
});
