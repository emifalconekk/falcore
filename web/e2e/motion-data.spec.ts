import { expect, test, type Page } from '@playwright/test';
import { mockApi, today } from './fixtures';

const steps = (n: number) => ({ ...today, widgets: { ...today.widgets, steps: n } });
const LAYOUT = { aiUsdThisMonth: 0, aiConfigured: true, todayCards: ['run', 'steps'] };

/** Notes each opacity fade the page starts, and the text of the element that fades. */
async function recordFades(page: Page) {
  await page.addInitScript(() => {
    const fades: string[] = [];
    Object.assign(window, { fades });
    const animate = Element.prototype.animate;
    Element.prototype.animate = function (frames, options) {
      if (JSON.stringify(frames).includes('opacity')) fades.push(this.textContent ?? '');
      return animate.call(this, frames, options);
    };
  });
  return () => page.evaluate(() => (window as unknown as { fades: string[] }).fades);
}

test('what loads fades in after its skeleton, without fading the title', async ({ page }) => {
  const fades = await recordFades(page);
  await mockApi(page);
  await page.goto('/');
  await expect(page.getByRole('button', { name: 'Mandar al reloj' })).toBeVisible();
  const faded = (await fades()).join('|');
  expect(faded).toContain('5 × 3 min a ritmo 5K');
  expect(faded).not.toContain('Garmin ·');
});

test('saved data shows at once, without a fade', async ({ page }) => {
  await mockApi(page);
  await page.goto('/');
  await expect(page.getByRole('button', { name: 'Mandar al reloj' })).toBeVisible();
  const fades = await recordFades(page);
  await page.reload();
  await expect(page.getByRole('button', { name: 'Mandar al reloj' })).toBeVisible();
  expect(await fades()).toEqual([]);
});

test('with reduced motion the content does not fade', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  const fades = await recordFades(page);
  await mockApi(page);
  await page.goto('/');
  await expect(page.getByRole('button', { name: 'Mandar al reloj' })).toBeVisible();
  expect(await fades()).toEqual([]);
});

test('after a sync only the digits that changed move, and the number is read whole', async ({ page }) => {
  let now = 8400;
  await mockApi(page, {
    'GET /settings': () => LAYOUT,
    'GET /today': () => steps(now),
    'POST /sync': () => { now = 8700; return { garmin: { days: 1 } }; },
  });
  await page.goto('/');
  const card = page.getByRole('button', { name: 'Pasos' });
  await expect(card).toContainText('8.400');
  // Slowed down, so the change can be looked at.
  await page.addStyleTag({ content: '.digit *{animation-duration:20s!important}' });
  await page.clock.install();
  await page.getByRole('button', { name: /Sincronizar Garmin/ }).click();
  await expect(card.locator('.digit')).toHaveCount(1);
  await expect(card.locator('.digit .was')).toHaveText('4');
  await expect(card.locator('.digit .now')).toHaveText('7');
  await expect(card).toHaveAccessibleDescription('8.700 hasta ahora');
  await page.clock.runFor(1000);
  await expect(card.locator('.digit')).toHaveCount(0);
  await expect(card.locator('.val')).toHaveText('8.700');
});

test('the check is drawn when the session reaches the watch, not when it was there already', async ({ page }) => {
  await mockApi(page, { 'POST /plan/sessions/s1/watch': () => ({ workoutId: 9 }) });
  await page.goto('/');
  await page.getByRole('button', { name: 'Mandar al reloj' }).click();
  const tag = page.locator('.tag', { hasText: 'En el reloj' });
  await expect(tag.locator('.check-draw')).toBeVisible();
  await page.getByRole('tab', { name: 'Cinta' }).click();
  await page.getByRole('tab', { name: 'Calle' }).click();
  await expect(tag).toBeVisible();
  await expect(tag.locator('.check-draw')).toHaveCount(0);
});

test('a copied widget shows a check for a moment', async ({ page, context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await mockApi(page, { 'POST /native/token': () => ({ token: 'invented' }) });
  await page.goto('/ajustes/widgets');
  const widget = page.getByRole('button', { name: 'Copiar Corrida', exact: true });
  await expect(widget.locator('.widget-copied')).toHaveCSS('opacity', '0');
  await widget.click();
  await expect(widget.locator('.widget-copied')).toHaveCSS('opacity', '1');
  await expect(widget.locator('.widget-copied')).toHaveCSS('opacity', '0');
});
