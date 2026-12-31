import { expect, test, type Page } from '@playwright/test';
import type { RunMapView } from '@panel/core';
import { mockApi } from './fixtures';
import { runMap, runTracks } from './map-fixtures';
import { mockStreets } from './street-tile';

async function openMap(page: Page, view: RunMapView = runMap, path = '/progreso?detalle=mapa') {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await mockApi(page, { 'GET /map': () => view, 'GET /map/tracks': () => runTracks });
  await page.goto(path);
  return page.getByRole('dialog', { name: 'Mapa de calor' });
}
const scale = (page: Page) => page.locator('.map-scale');
const picture = (page: Page) => page.getByRole('dialog').getByRole('img').evaluate((c) => (c as HTMLCanvasElement).toDataURL());

/** Fingers over the map, as the phone sends them: from each first point to each last one. */
async function fingers(page: Page, ...moves: { from: [number, number]; to: [number, number] }[]) {
  const box = (await page.getByRole('dialog').getByRole('img').boundingBox())!;
  const client = await page.context().newCDPSession(page);
  const at = (t: number) => moves.map(({ from, to }, id) => ({ id, x: box.x + from[0] + (to[0] - from[0]) * t, y: box.y + from[1] + (to[1] - from[1]) * t }));
  await client.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: at(0) });
  for (let i = 1; i <= 8; i += 1) await client.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: at(i / 8) });
  await client.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
}

test('the card says in how many places and km, and opens the map', async ({ page }) => {
  await openMap(page, runMap, '/progreso');
  const card = page.getByRole('button', { name: 'Mapa de calor' });
  await expect(card).toContainText('3Lugares');
  await expect(card).toContainText('164 kmEn la calle');
  await expect(card.getByRole('img')).toHaveAccessibleName('Mapa de 3 lugares: Puerto Sur, 112 km; Villa del Lago, 40 km; Isla Norte, 12 km');
  await card.click();
  await expect(page.getByRole('dialog', { name: 'Mapa de calor' })).toBeVisible();
});

test('lists the places from more to fewer km, and tapping one takes the map to its streets', async ({ page }) => {
  const sheet = await openMap(page);
  const places = sheet.locator('.place');
  await expect(places).toHaveText([/Puerto Sur14 corridas · última 4 mar112 km/, /Villa del Lago4 corridas.*40 km/, /Isla Norte1 corrida .*12 km/]);
  await expect(scale(page)).toHaveText('100 km');
  await places.nth(0).click();
  await expect(scale(page)).toHaveText('1 km');
  await expect(sheet.locator('.place-stats')).toContainText('Ritmo medio');
  await places.nth(0).click();
  await expect(scale(page)).toHaveText('100 km');
});

test('the color can show pace or heart rate, with what each end means', async ({ page }) => {
  const sheet = await openMap(page);
  await expect(sheet.locator('.map-ramp')).toHaveText('Menos kmMás km');
  const heat = await picture(page);
  await sheet.getByRole('radio', { name: 'Ritmo' }).click();
  await expect(sheet.locator('.map-ramp')).toHaveText(/\d:\d\d\/km\d:\d\d\/km/);
  await expect(sheet.locator('.place').first()).toContainText('/km');
  expect(await picture(page)).not.toBe(heat);
  await sheet.getByRole('radio', { name: 'Pulso' }).click();
  await expect(sheet.locator('.map-ramp')).toHaveText(/\d+ lpm\d+ lpm/);
});

test('the colors are the ones of any heat map: from blue to red', async ({ page }) => {
  const sheet = await openMap(page);
  const colors = await sheet.locator('.map-ramp i').evaluate((el) => getComputedStyle(el).backgroundImage.match(/\d+, \d+, \d+/g)!.map((c) => c.split(', ').map(Number)));
  const strongest = ([r, g, b]: number[]) => ['red', 'green', 'blue'][[r!, g!, b!].indexOf(Math.max(r!, g!, b!))];
  expect(strongest(colors[0]!)).toBe('blue');
  expect(colors.map(strongest)).toContain('green');
  expect(strongest(colors.at(-1)!)).toBe('red');
});

test('one finger moves the map and two bring it closer; the sheet stays where it was', async ({ page }) => {
  const sheet = await openMap(page);
  await expect(scale(page)).toBeVisible();
  const before = (await sheet.boundingBox())!;
  const first = await picture(page);
  const far = await scale(page).textContent();
  await fingers(page, { from: [120, 60], to: [180, 200] });
  await expect.poll(() => picture(page)).not.toBe(first);
  await expect(scale(page)).toHaveText(far!);
  await fingers(page, { from: [150, 150], to: [40, 150] }, { from: [190, 150], to: [300, 150] });
  await expect(scale(page)).not.toHaveText(far!);
  expect(await sheet.boundingBox()).toEqual(before);
  expect(await sheet.locator('.sheet-body').evaluate((el) => el.scrollTop)).toBe(0);
  expect(await page.evaluate(() => window.visualViewport!.scale)).toBe(1);
});

test('up close it shows the streets of the city, and from afar it does not ask for them', async ({ page }) => {
  const sheet = await openMap(page);
  const asked = await mockStreets(page);
  await expect(scale(page)).toHaveText('100 km');
  await page.waitForTimeout(400);
  expect(asked).toEqual([]);
  await sheet.locator('.place').first().click();
  await expect(scale(page)).toHaveText('1 km');
  const bare = await picture(page);
  await expect.poll(() => asked.length).toBeGreaterThan(0);
  await expect.poll(() => picture(page)).not.toBe(bare);
  // A handful covers the map, all of the same zoom, each asked for once.
  expect(asked.length).toBeLessThanOrEqual(9);
  expect(new Set(asked).size).toBe(asked.length);
  expect(new Set(asked.map((path) => path.split('/')[4])).size).toBe(1);
  await expect(sheet).toContainText('OpenStreetMap');
});

test('if the streets do not arrive, the routes are still there', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  const sheet = await openMap(page);
  await page.route('**/api/map/tiles/**', (route) => route.fulfill({ status: 502, json: { error: 'no_streets' } }));
  const failed = page.waitForResponse('**/api/map/tiles/**');
  await sheet.locator('.place').first().click();
  await failed;
  await expect(scale(page)).toHaveText('1 km');
  await expect(sheet.locator('.place-stats')).toBeVisible();
  expect(errors).toEqual([]);
});

test('the buttons do the same as the fingers', async ({ page }) => {
  const sheet = await openMap(page);
  const fitted = await scale(page).textContent();
  await sheet.getByRole('button', { name: 'Acercar' }).click();
  await expect(scale(page)).not.toHaveText(fitted!);
  await sheet.getByRole('button', { name: 'Mundo' }).click();
  await expect(scale(page)).toHaveText(/^\d\.?000 km$/);
});

test('the period changes the places, and what stays out is said', async ({ page }) => {
  const sheet = await openMap(page);
  await expect(sheet).toContainText('En cinta corriste 6 km, que no van al mapa. 1 corrida en la calle sin GPS.');
  await sheet.getByRole('radio', { name: 'Mes' }).click();
  await expect(sheet.locator('.place')).toHaveCount(1);
});

test('a period with only treadmill says so in a line, with no empty map', async ({ page }) => {
  const sheet = await openMap(page, { ...runMap, runs: runMap.runs.filter((r) => r.surface === 'treadmill') });
  await expect(sheet).toContainText('Ninguna corrida en la calle en este período.');
  await expect(sheet.getByRole('img')).toHaveCount(0);
});

test('while old routes are still arriving, the card says it', async ({ page }) => {
  await openMap(page, { ...runMap, pending: 2, runs: runMap.runs.map((r) => ({ ...r, at: null })) }, '/progreso');
  await expect(page.getByRole('button', { name: 'Mapa de calor' })).toContainText('Se están cargando los recorridos');
});

test('open, the map brings the missing routes a few at a time and then shows them', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  let pending = 12;
  let release = () => {};
  const held = new Promise<void>((resolve) => { release = resolve; });
  await mockApi(page, {
    'GET /map': () => (pending ? { ...runMap, pending, runs: runMap.runs.map((r) => ({ ...r, at: r.id === 'm30' ? r.at : null })) } : runMap),
    'GET /map/tracks': () => runTracks,
    'POST /map/tracks': async () => {
      if (pending === 2) await held;
      return { pending: (pending = Math.max(0, pending - 5)) };
    },
  });
  await page.goto('/progreso?detalle=mapa');
  const sheet = page.getByRole('dialog', { name: 'Mapa de calor' });
  await expect(sheet.getByRole('status')).toHaveText('Trayendo recorridos de Garmin. Faltan 2.');
  release();
  await expect(sheet.locator('.place')).toHaveCount(3);
  await expect(sheet.getByRole('status')).toHaveCount(0);
});

test('if Garmin gives no more routes, the map stops asking', async ({ page }) => {
  let asked = 0;
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await mockApi(page, { 'GET /map': () => ({ ...runMap, pending: 4 }), 'GET /map/tracks': () => runTracks, 'POST /map/tracks': () => ({ pending: (asked += 1) && 4 }) });
  await page.goto('/progreso?detalle=mapa');
  const sheet = page.getByRole('dialog', { name: 'Mapa de calor' });
  await expect(sheet).toContainText('Faltan recorridos de corridas viejas.');
  await expect.poll(() => asked).toBe(1);
  await expect(sheet.getByRole('status')).toHaveCount(0);
  await page.waitForTimeout(500);
  expect(asked).toBe(1);
});

test('the map opens without signal, from the copy on the phone', async ({ page }) => {
  await openMap(page);
  await expect(scale(page)).toBeVisible();
  await page.route('**/api/**', (route) => route.abort());
  await page.reload();
  await expect(page.getByRole('dialog', { name: 'Mapa de calor' }).locator('.place')).toHaveCount(3);
});
