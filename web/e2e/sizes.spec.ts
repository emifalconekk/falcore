import { expect, test, type Page } from '@playwright/test';
import { mockApi } from './fixtures';

const MIN_TEXT_PX = 11;
const MIN_TARGET_PX = 44;

const SCREENS = [
  '/', '/calendario', '/chat', '/progreso', '/progreso?ver=gimnasio', '/progreso?ver=metas', '/sueno',
  '/ajustes', '/ajustes/metas', '/ajustes/metas-sueno', '/ajustes/memoria', '/actividades',
];

/** Visible text smaller than the minimum, as drawn (SVG text scaled by its chart's width). */
async function smallText(page: Page): Promise<string[]> {
  return page.evaluate((min) => {
    const found: string[] = [];
    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    for (let node = walker.nextNode(); node; node = walker.nextNode()) {
      const text = node.textContent?.trim();
      const el = node.parentElement;
      if (!text || !el || el.closest('[aria-hidden="true"]:not(svg[role="img"] *)') && !el.closest('svg')) continue;
      const box = el.getBoundingClientRect();
      if (box.width === 0 || box.height === 0 || getComputedStyle(el).visibility === 'hidden') continue;
      let size = parseFloat(getComputedStyle(el).fontSize);
      const svg = el.closest('svg');
      if (svg?.viewBox.baseVal?.width) size *= svg.getBoundingClientRect().width / svg.viewBox.baseVal.width;
      if (size < min - 0.05) found.push(`${size.toFixed(1)}px "${text.slice(0, 20)}"`);
    }
    return found;
  }, MIN_TEXT_PX);
}

/** Buttons whose tap area is under 44 px on a side. */
async function smallTargets(page: Page): Promise<string[]> {
  return page.evaluate((min) => [...document.querySelectorAll<HTMLElement>('button, [role="button"], a.chip, a.btn')]
    .filter((el) => {
      const box = el.getBoundingClientRect();
      return box.width > 0 && box.height > 0 && (box.width < min - 0.5 || box.height < min - 0.5);
    })
    .map((el) => `${Math.round(el.getBoundingClientRect().width)}×${Math.round(el.getBoundingClientRect().height)} "${(el.getAttribute('aria-label') ?? el.textContent ?? '').trim().slice(0, 24)}"`), MIN_TARGET_PX);
}

for (const path of SCREENS) {
  test(`${path}: no text under ${MIN_TEXT_PX} px and no button under ${MIN_TARGET_PX} px`, async ({ page }) => {
    await mockApi(page);
    await page.goto(path);
    await page.locator('h1').first().waitFor();
    await page.waitForTimeout(400);
    expect.soft(await smallText(page), 'small text').toEqual([]);
    expect.soft(await smallTargets(page), 'small buttons').toEqual([]);
  });
}

test('Editar Hoy: the buttons to take a card out have a 44 px tap area', async ({ page }) => {
  await mockApi(page);
  await page.goto('/');
  await page.getByRole('button', { name: 'Editar Hoy' }).click();
  await expect(page.getByRole('button', { name: /^Quitar / }).first()).toBeVisible();
  // They pop in: measure once the animation is over.
  await page.waitForTimeout(500);
  expect(await smallTargets(page)).toEqual([]);
  expect(await smallText(page)).toEqual([]);
});
