// The design rules, checked on every screen and sheet at three iPhone widths: even margins, whole texts,
// readable sizes, enough contrast, room for the finger, and nothing over anything else.
import { expect, test, type Page } from '@playwright/test';
import { mockFullApi } from './full-fixtures';

const WIDTHS = [375, 390, 430];
const TEXT_PX = 15;
/** The tab bar, the numbers on a chart's axis and the calendar's labels, seven to a row. */
const LABEL_PX = 13;
const GUTTER_PX = 16;

const SCREENS = [
  '/', '/calendario', '/calendario?dia=2030-03-07', '/chat', '/chat/t7', '/chat/nueva', '/progreso', '/progreso?ver=gimnasio', '/progreso?ver=metas', '/sueno',
  '/ajustes', '/ajustes/metas', '/ajustes/metas-sueno', '/ajustes/memoria', '/ajustes/widgets', '/actividades',
];
const SHEETS = [
  ...['vdot', 'sueno', 'battery', 'hrv', 'fc', 'calories', 'week', 'lastRun', 'race', 'load', 'steps', 'weight', 'agregar', 'mover'].map((k) => `/?detalle=${k}`),
  ...['vdot', 'efficiency', 'paceAtHr', 'predictions', 'paces', 'km', 'load', 'mapa'].map((k) => `/progreso?detalle=${k}`),
  ...['grupos', 'sesion:g2', 'rutina:r1', 'ejercicio:sq'].map((k) => `/progreso?ver=gimnasio&detalle=${k}`),
  ...['meta:1', 'metasueno:hours'].map((k) => `/progreso?ver=metas&detalle=${k}`),
  ...['noche', 'tendencia', 'sueno-hrv', 'sueno-entreno', 'sueno-corridas'].map((k) => `/sueno?detalle=${k}`),
  '/calendario?detalle=running:c9', '/calendario?dia=2030-03-07&detalle=gym-hacer', '/actividades?detalle=actividad:a0', '/ajustes?detalle=ia',
];

type Rules = { text: number; label: number; gutter: number };

/** Everything on screen that breaks a rule, in words. Runs inside the page. */
function brokenRules({ text: minText, label: minLabel, gutter }: Rules): string[] {
  const root = document.querySelector('.sheet') ?? document.body;
  const width = window.innerWidth;
  const found = new Set<string>();
  const rgba = (color: string) => { const [r = 0, g = 0, b = 0, a = 1] = (color.match(/[\d.]+/g) ?? []).map(Number); return [r, g, b, a] as const; };
  const over = ([r, g, b, a]: readonly number[], under: readonly number[]) => [r!, g!, b!].map((c, i) => c * a! + under[i]! * (1 - a!));
  const backdrop = (el: Element | null): number[] => {
    if (!el) return [0, 0, 0];
    const color = rgba(getComputedStyle(el).backgroundColor);
    return color[3] === 1 ? color.slice(0, 3) : over(color, backdrop(el.parentElement));
  };
  const luminance = (c: number[]) => { const [r, g, b] = c.map((v) => { const s = v / 255; return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4; }); return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!; };
  const seen: { text: string; box: DOMRect; layer: string }[] = [];
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    const el = node.parentElement!;
    const text = node.textContent!.trim();
    if (!text || el.closest('.sr, .toast, .swipe-del, .swipe-pin, .widget-art, .digit .was, title, script, style, symbol')) continue;
    if (root === document.body && el.closest('.shade')) continue;
    // Word by word: the space left hanging at the end of a line is not something you see.
    const boxes = [...node.textContent!.matchAll(/\S+/g)].flatMap((word) => {
      const range = document.createRange();
      range.setStart(node, word.index);
      range.setEnd(node, word.index + word[0].length);
      return [...range.getClientRects()];
    }).filter((b) => b.width > 0 && b.height > 0);
    if (!boxes.length || !el.checkVisibility()) continue;
    const name = `"${text.slice(0, 32)}"`;
    const css = getComputedStyle(el);
    if (/\d/.test(text) && !css.fontVariantNumeric.includes('tabular-nums')) found.add(`números de ancho desparejo: ${name}`);
    const svg = el.closest('svg');
    const bar = el.closest('.tabbar') !== null;
    const scale = svg?.viewBox.baseVal?.width ? svg.getBoundingClientRect().width / svg.viewBox.baseVal.width : 1;
    const size = parseFloat(css.fontSize) * scale;
    if (size < (svg || bar || el.closest('.callabel') ? minLabel : minText) - 0.05) found.add(`chico: ${name} ${size.toFixed(1)} px`);
    const boxed = el.closest('.card');
    const card = boxed && getComputedStyle(boxed).borderTopWidth !== '0px' ? boxed.getBoundingClientRect() : null; // inside a sheet the card has no edge
    const slides = el.closest('.widget-themes') !== null;
    for (const box of boxes) {
      const edge = bar || el.closest('.calrow') ? 0 : gutter - 0.6;
      if (!slides && (box.left < edge || box.right > width - edge)) found.add(`margen: ${name} de ${Math.round(box.left)} a ${Math.round(box.right)} en ${width}`);
      if (card && !el.closest('.calrow') && (box.left < card.left + 11 || box.right > card.right - 11)) found.add(`pegado al borde: ${name}`);
      seen.push({ text: name, box, layer: el.closest('.tabbar, .pinned-bar, .composer')?.className ?? '' });
    }
    for (let up: Element | null = el; up && up !== root; up = up.parentElement) {
      const s = getComputedStyle(up);
      if ((s.overflowX === 'hidden' || s.textOverflow === 'ellipsis') && up.scrollWidth > up.clientWidth + 1 && !up.closest('.swipe')) found.add(`cortado: ${name}`);
    }
    const ink = rgba(svg && !svg.classList.contains('ic') ? css.fill : css.color);
    const behind = backdrop(el);
    const [a, b] = [luminance(over(ink, behind)), luminance(behind)];
    const disabled = el.closest(':disabled, [aria-disabled=true]') !== null;
    if (!disabled && (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05) < 4.45) found.add(`contraste: ${name}`);
  }
  seen.forEach((p, i) => seen.slice(i + 1).forEach((q) => {
    if (p.layer !== q.layer) return; // what scrolls passes behind the fixed bars
    const x = Math.min(p.box.right, q.box.right) - Math.max(p.box.left, q.box.left);
    const y = Math.min(p.box.bottom, q.box.bottom) - Math.max(p.box.top, q.box.top);
    if (x > 1.5 && y > 6) found.add(`encimado: ${p.text} con ${q.text}`);
  }));
  for (const el of root.querySelectorAll<HTMLElement>('button, a, input, textarea, select, summary')) {
    if (!el.checkVisibility() || el.closest('.swipe-del')) continue;
    if (root === document.body && el.closest('.shade')) continue;
    const box = el.getBoundingClientRect();
    if (el.closest('.chat-note, .retry')) continue; // links inside a sentence
    if (box.width && (box.width < 43.5 || box.height < 43.5)) found.add(`toque: ${el.getAttribute('aria-label') ?? el.textContent!.trim().slice(0, 24)} ${Math.round(box.width)}×${Math.round(box.height)}`);
  }
  for (const el of root.querySelectorAll('input, textarea, select')) if (!getComputedStyle(el).fontVariantNumeric.includes('tabular-nums')) found.add(`números de ancho desparejo en el campo ${el.getAttribute('aria-label') ?? el.id}`);
  for (const el of root.querySelectorAll('.card .card, .blk .card, .card .blk, .card .reading')) found.add(`recuadro adentro de otro: ${el.textContent!.trim().slice(0, 24)}`);
  if (document.documentElement.scrollWidth > width) found.add('la pantalla se desborda a lo ancho');
  return [...found];
}

/** Scrolled to the end, the last content clears the tab bar. */
function hiddenByTabBar(): string[] {
  const bar = document.querySelector('.tabbar')!.getBoundingClientRect().top;
  const last = Math.max(...[...document.querySelectorAll('main section > *')].map((el) => el.getBoundingClientRect().bottom));
  return last > bar ? [`tapado por la barra: ${Math.round(last - bar)} px`] : [];
}

async function open(page: Page, path: string) {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await mockFullApi(page);
  await page.goto(path);
  await page.locator('h1').first().waitFor();
  await page.waitForLoadState('networkidle');
  await page.waitForTimeout(150);
}

const RULES: Rules = { text: TEXT_PX, label: LABEL_PX, gutter: GUTTER_PX };

for (const width of WIDTHS) {
  test.describe(`${width} px`, () => {
    test.use({ viewport: { width, height: 844 } });
    for (const path of SCREENS) {
      test(`${path} follows the design rules`, async ({ page }) => {
        await open(page, path);
        expect.soft(await page.evaluate(brokenRules, RULES)).toEqual([]);
        await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
        expect(await page.evaluate(hiddenByTabBar)).toEqual([]);
      });
    }
    for (const path of SHEETS) {
      test(`${path} follows the design rules`, async ({ page }) => {
        await open(page, path);
        await expect(page.getByRole('dialog')).toBeVisible();
        expect(await page.evaluate(brokenRules, RULES)).toEqual([]);
      });
    }
  });
}
