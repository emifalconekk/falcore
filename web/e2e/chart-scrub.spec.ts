import { expect, test, type Locator, type Page } from '@playwright/test';
import { mockApi, progress, TODAY } from './fixtures';

/** Moves the pointer over a chart at a fraction of its width and returns the label it shows. */
async function scrub(chart: Locator, at = 0.5) {
  const box = (await chart.boundingBox())!;
  await chart.hover({ position: { x: box.width * at, y: box.height / 2 } });
  return chart.locator('.scrub-mark');
}

const withLoad = {
  ...progress,
  running: { ...progress.running, load: [{ date: '2030-03-05', acute: 300, chronic: 280, ratio: 1.07 }, { date: TODAY, acute: 310, chronic: 282, ratio: 1.1 }] },
};

test('Progreso: km bars have values on the axis and show the value under the finger', async ({ page }) => {
  await mockApi(page);
  await page.goto('/progreso');
  const km = page.getByRole('img', { name: /Km corridos/ }).first();
  await expect(km.locator('.axis-value').first()).toHaveText(/\d/);
  await expect(await scrub(km, 0.9)).toContainText('km');
});

test('Progreso: the load chart draws the calm zone and shows the value under the finger', async ({ page }) => {
  await mockApi(page, { 'GET /progress': () => withLoad });
  await page.goto('/progreso');
  const load = page.getByRole('img', { name: /zona tranquila de 0,8 a 1,3/ });
  await expect(load.locator('.calm-band')).toHaveCount(1);
  await expect(await scrub(load, 0.9)).toContainText('1,10');
});

test('Sueño: the last 7 days name each bar, say which numbers are averages, and scrub', async ({ page }) => {
  await mockApi(page);
  await page.goto('/sueno');
  const card = page.getByRole('button', { name: 'Últimos 7 días' });
  const windows = card.getByRole('img', { name: /Horarios de los últimos 7 días/ });
  await expect(windows.locator('.bar-day')).toHaveCount(2);
  await expect(card).toContainText('Puntaje promedio');
  await expect(card).toContainText('Horas promedio');
  await expect(await scrub(windows, 0.5)).toContainText(/\d\d:\d\d a \d\d:\d\d/);
});

async function openNight(page: Page) {
  await mockApi(page);
  await page.goto('/sueno');
  await page.getByRole('button', { name: 'Anoche' }).click();
  return page.getByRole('dialog');
}

test('the night phases show the hour and the phase under the finger, and no hour is cut', async ({ page }) => {
  const sheet = await openNight(page);
  const phases = sheet.getByRole('img', { name: /Fases hora por hora/ });
  await expect(await scrub(phases, 0.3)).toContainText(/\d{1,2}:\d\d · (Profundo|Ligero|REM|Despierto)/);
  const svg = (await phases.boundingBox())!;
  for (const hour of await phases.locator('.axis-value').all()) {
    const box = (await hour.boundingBox())!;
    expect(box.x + box.width).toBeLessThanOrEqual(svg.x + svg.width + 0.5);
    expect(box.x).toBeGreaterThanOrEqual(svg.x - 0.5);
  }
});

test('Sueño y HRV says what it compares, names its axes and scrubs', async ({ page }) => {
  await mockApi(page);
  await page.goto('/sueno');
  await page.getByRole('button', { name: 'Sueño y HRV' }).click();
  const sheet = page.getByRole('dialog', { name: 'Sueño y HRV' });
  await expect(sheet).toContainText('Las noches de 80 o más, tu HRV da 11 ms más');
  const chart = sheet.getByRole('img', { name: /Puntaje de cada noche contra la HRV/ });
  await expect(chart).toContainText('Puntaje de la noche');
  await expect(chart).toContainText('HRV (ms)');
  await expect(await scrub(chart, 0.85)).toContainText('ms');
});

type Part = Record<string, unknown>;
async function chatWith(page: Page, parts: Part[]) {
  await page.clock.setFixedTime(new Date(`${TODAY}T15:00:00Z`));
  await mockApi(page, {
    'GET /threads/t7': () => ({ id: 't7', title: 'Charla', coach: { state: 'ok', resetsOn: null }, messages: [
      { id: 1, role: 'user', text: 'Hola', parts: [{ kind: 'text', text: 'Hola' }], at: '' },
      { id: 2, role: 'assistant', text: '', parts, at: '' },
    ] }),
  });
  await page.goto('/chat/t7');
}

test('chat cards show the value under the finger: trend, forecast, heart rate and week', async ({ page }) => {
  await chatWith(page, [
    { kind: 'block', block: { type: 'trend', metric: 'vdot', title: 'VDOT · último mes', unit: '', points: [{ date: '2030-03-04', value: 46.1 }, { date: '2030-03-05', value: 46.6 }, { date: TODAY, value: 47.3 }] } },
    { kind: 'block', block: { type: 'forecast', title: 'Jueves 7 · por hora', hours: [{ time: '2030-03-07T07:00', tempC: 18, dewC: 12 }, { time: '2030-03-07T08:00', tempC: 19, dewC: 13 }, { time: '2030-03-07T13:00', tempC: 27, dewC: 19 }], best: '2030-03-07T07:00' } },
    { kind: 'block', block: { type: 'hr', title: 'FC', ceiling: 150, minutesAbove: 3, paceAtHr: null, points: [{ t: 0, hr: 120 }, { t: 600, hr: 145 }, { t: 1200, hr: 155 }] } },
    { kind: 'block', block: { type: 'week', title: 'Semana del 4 mar al 10 mar', days: [
      { date: '2030-03-04', run: 'done', gym: true }, { date: '2030-03-05', run: null, gym: true }, { date: '2030-03-06', run: 'missed', gym: false },
      { date: '2030-03-07', run: 'planned', gym: false }, { date: '2030-03-08', run: null, gym: false }, { date: '2030-03-09', run: null, gym: false }, { date: '2030-03-10', run: null, gym: false },
    ], runs: { done: 1, planned: 3 }, gym: 2, vdot: null, sleepHours: null } },
  ]);
  await expect(await scrub(page.getByRole('img', { name: /VDOT · último mes/ }), 0.95)).toContainText('47,3');
  await expect(await scrub(page.getByRole('img', { name: /Jueves 7 · por hora/ }), 0.02)).toContainText('07:00 · 18 °C');
  await expect(await scrub(page.getByRole('img', { name: /FC durante la corrida/ }), 0.98)).toContainText('155 lpm');
  await expect(await scrub(page.getByRole('img', { name: /L: corrida hecha/ }), 0.05)).toContainText('lun 4 mar · corrida hecha y gimnasio');
});
