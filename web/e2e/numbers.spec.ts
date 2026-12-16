import { expect, test, type Page } from '@playwright/test';
import { TODAY_CARDS } from '@panel/core';
import { activities, mockApi, progress, series, sleep, today, TODAY } from './fixtures';

/** Counts the API defines as whole numbers (ids, plan repeats, streaks, sets): those stay as they are. */
const COUNTS = new Set(['id', 'times', 'minutes', 'streak', 'streaks', 'sets', 'sessions']);

/** Every measured number gets long decimals, as Garmin may send them: 80 → 80.123457. */
function withDecimals<T>(value: T): T {
  if (typeof value === 'number') return (Number.isInteger(value) ? value + 0.123457 : value + 0.000123) as T;
  if (Array.isArray(value)) return value.map(withDecimals) as T;
  if (value && typeof value === 'object') return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, COUNTS.has(k) ? v : withDecimals(v)])) as T;
  return value;
}

/** A JavaScript decimal point that is not the thousands dot of "8.400": a number shown raw. */
const RAW_NUMBER = /\d\.(?!\d{3}(?!\d))\d+/;

async function expectFormatted(page: Page, where: string, check = expect) {
  const text = await page.locator('body').innerText();
  const all = [...text.matchAll(new RegExp(`.{0,25}${RAW_NUMBER.source}.{0,10}`, 'g'))].map((m) => m[0].replace(/\n/g, ' | '));
  check(all, `raw numbers on ${where}`).toEqual([]);
}

test.beforeEach(async ({ page }) => {
  await page.clock.setFixedTime(new Date(`${TODAY}T15:00:00Z`));
  await mockApi(page, {
    'GET /today': () => withDecimals(today),
    'GET /sleep': () => withDecimals(sleep),
    'GET /progress': () => withDecimals(progress),
    'GET /activities': () => withDecimals(activities),
    'GET /series': (route) => {
      const q = new URL(route.request().url()).searchParams;
      return withDecimals(series(q.get('metric')!, q.get('period')!));
    },
    'GET /settings': () => ({ caloriePhase: 'maintain', aiUsdThisMonth: 0.4234567, aiConfigured: true, todayCards: [...TODAY_CARDS] }),
  });
});

test('every Today card and its sheet show formatted numbers', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByText('5 × 3 min a ritmo 5K')).toBeVisible();
  await expectFormatted(page, 'Hoy');
  const cards = page.locator('button[aria-haspopup="dialog"]');
  const count = await cards.count();
  for (let i = 0; i < count; i++) {
    const card = cards.nth(i);
    await card.click();
    const sheet = page.getByRole('dialog');
    await expect(sheet).toBeVisible();
    const name = await sheet.locator('h2').innerText();
    await page.locator('.sheet-body').evaluate((el) => el.scrollTo(0, el.scrollHeight));
    await page.waitForTimeout(300);
    // Soft, so one run lists every sheet with a raw number.
    await expectFormatted(page, `the sheet "${name}"`, expect.soft);
    await page.keyboard.press('Escape');
    await expect(sheet).toBeHidden();
  }
});

for (const path of ['/calendario', '/progreso', '/progreso?ver=gimnasio', '/progreso?ver=metas', '/sueno', '/actividades', '/ajustes']) {
  test(`${path} shows formatted numbers`, async ({ page }) => {
    await page.goto(path);
    await page.waitForLoadState('networkidle');
    await page.waitForTimeout(300);
    await expectFormatted(page, path);
  });
}
