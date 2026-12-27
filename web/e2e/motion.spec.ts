import { expect, test, type Page } from '@playwright/test';
import { FAST_MS, QUICK_MS } from '../src/lib/durations';
import { mockApi } from './fixtures';

async function openToday(page: Page) {
  await mockApi(page, { 'POST /sync': () => ({ garmin: { days: 1 } }) });
  await page.goto('/');
  await expect(page.getByRole('button', { name: /Sincronizar Garmin/ })).toBeVisible();
}

test('a notice stays at least three seconds and leaves with its text on', async ({ page }) => {
  await openToday(page);
  // Watched from inside the page: the exit lasts a quarter of a second.
  const notice = page.evaluate(() => new Promise<{ shownMs: number; textWhileLeaving: string }>((resolve) => {
    const toast = document.querySelector('.toast')!;
    let shownAt = 0;
    new MutationObserver(() => {
      const on = toast.classList.contains('on');
      if (on && !shownAt) shownAt = performance.now();
      if (!on && shownAt) resolve({ shownMs: performance.now() - shownAt, textWhileLeaving: toast.textContent! });
    }).observe(toast, { attributes: true, childList: true, subtree: true });
  }));
  await page.getByRole('button', { name: /Sincronizar Garmin/ }).click();
  const { shownMs, textWhileLeaving } = await notice;
  expect(textWhileLeaving).toBe('Datos de Garmin al día.');
  expect(shownMs).toBeGreaterThanOrEqual(2990);
  await expect(page.getByText('Datos de Garmin al día.')).toHaveCount(0);
});

test('the pill of a segmented control moves with transform, not by relayout', async ({ page }) => {
  await openToday(page);
  const pill = page.locator('.seg-pill').first();
  const at = async () => ({ left: await pill.evaluate((el) => getComputedStyle(el).left), x: (await pill.boundingBox())!.x });
  const street = await at();
  await page.getByRole('tab', { name: 'Cinta' }).click();
  await expect.poll(async () => (await at()).x).toBeLessThan(street.x - 50);
  expect((await at()).left).toBe(street.left);
  // At rest it covers the chosen option.
  await expect.poll(async () => Math.abs((await at()).x - (await page.getByRole('tab', { name: 'Cinta' }).boundingBox())!.x)).toBeLessThan(4);
});

test('a button sinks under the finger and comes back', async ({ page }) => {
  await openToday(page);
  const button = page.getByRole('button', { name: 'Mandar al reloj' });
  await button.hover();
  await page.mouse.down();
  await expect(button).toHaveCSS('scale', '0.97');
  await page.mouse.move(0, 0);
  await page.mouse.up();
  await expect(button).toHaveCSS('scale', 'none');
});

test('with reduced motion a button does not move', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await openToday(page);
  const button = page.getByRole('button', { name: 'Mandar al reloj' });
  await button.hover();
  await page.mouse.down();
  await expect(button).toHaveCSS('scale', 'none');
  await page.mouse.up();
});

test('the code waits exactly as long as the styles animate', async ({ page }) => {
  await openToday(page);
  const css = await page.evaluate(() => ['quick', 'fast'].map((name) => getComputedStyle(document.documentElement).getPropertyValue(`--duration-${name}`).trim()));
  const ms = css.map((value) => (value.endsWith('ms') ? parseFloat(value) : parseFloat(value) * 1000));
  expect(ms).toEqual([QUICK_MS, FAST_MS]);
});
