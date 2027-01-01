import { expect, test, type Page } from '@playwright/test';
import { calendar, mockApi, TODAY } from './fixtures';

async function openCalendar(page: Page, day?: string) {
  await page.clock.setFixedTime(new Date(`${TODAY}T15:00:00Z`));
  await mockApi(page);
  await page.goto(day ? `/calendario?dia=${day}` : '/calendario');
}
const grid = (page: Page) => page.getByRole('grid', { name: /Mes de/ });

test('the month is the title, with the year below, and ‹ Hoy › move between months', async ({ page }) => {
  await openCalendar(page);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Marzo');
  await expect(page.locator('main header')).toContainText('2030');
  await page.getByRole('button', { name: 'Mes siguiente' }).click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Abril');
  await page.getByRole('button', { name: 'Hoy' }).click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Marzo');
  await page.getByRole('button', { name: 'Mes anterior' }).click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Febrero');
});

test('swiping the month goes to the next or the previous one', async ({ page }) => {
  await openCalendar(page);
  const box = (await grid(page).boundingBox())!;
  const y = box.y + box.height / 2;
  await page.mouse.move(box.x + box.width - 20, y);
  await page.mouse.down();
  await page.mouse.move(box.x + 20, y, { steps: 5 });
  await page.mouse.up();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Abril');
  // The second swipe needs April's grid drawn; before that the finger lands on the loading state.
  await expect(page.getByRole('grid', { name: /abril/i })).toBeVisible();
  await page.mouse.move(box.x + 20, y);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width - 20, y, { steps: 5 });
  await page.mouse.up();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Marzo');
});

const label = (page: Page, day: RegExp) => page.getByRole('button', { name: day }).locator('.callabel');
/** The colour the eye sees: of the fill, or of the line around a skipped one. */
const colorOf = (page: Page, kind: string) => page.locator(`.callabel.${kind}`).first().evaluate((el) => getComputedStyle(el).getPropertyValue('--kind').trim());

test('each activity is a label with what it is and its km: full when done, dark to do, crossed out when skipped', async ({ page }) => {
  await page.clock.setFixedTime(new Date(`${TODAY}T15:00:00Z`));
  await mockApi(page, { 'GET /calendar': () => calendar.map((d) => (d.run && d.date === TODAY ? { ...d, run: { ...d.run, km: 6.6 } } : d)) });
  await page.goto('/calendario');
  const done = label(page, /^Lunes 4 mar, corrida hecha/);
  await expect(done).toHaveText('Suave8 km');
  await expect(done).toHaveClass(/done/);
  const todo = label(page, /^Miércoles 6 mar, corrida planificada/);
  await expect(todo).toHaveText('Calidad7 km');
  await expect(todo).toHaveClass(/todo/);
  const missed = label(page, /^Sábado 2 mar, corrida salteada/);
  await expect(missed).toContainText('Larga');
  await expect(missed).toHaveCSS('text-decoration-line', 'line-through');
  await expect(label(page, /^Martes 5 mar, gimnasio hecho/)).toHaveText('Pierna');
  await expect(label(page, /^Martes 12 mar, gimnasio planificado/)).toHaveClass(/todo/);
});

test('each kind has its own colour, and a run, an extra and the gym of one day go in separate labels', async ({ page }) => {
  await page.clock.setFixedTime(new Date(`${TODAY}T15:00:00Z`));
  const run = calendar.find((d) => d.run)!.run!;
  const extra = calendar.find((d) => d.done.runs.length)!.done.runs[0]!;
  const day = (date: string, kind: string, status = 'planned') => ({ ...calendar[0]!, date, run: { ...run, id: date, date, kind, status, activityId: null }, gym: null, done: { runs: [], gym: false } });
  const full = { ...day('2030-03-04', 'test', 'done'), gym: 'Pierna', done: { runs: [{ ...extra, id: 'x', distanceKm: 3.1 }], gym: true } };
  await mockApi(page, { 'GET /calendar': () => [full, day('2030-03-20', 'easy'), day('2030-03-21', 'long'), day('2030-03-22', 'quality')] });
  await page.goto('/calendario');
  await expect(label(page, /^Lunes 4 mar, test hecho, corrida extra, gimnasio hecho/)).toHaveText([/^Test/, 'Extra3 km', 'Pierna']);
  const colors = await Promise.all(['easy', 'long', 'quality', 'test', 'gym', 'extra'].map((kind) => colorOf(page, kind)));
  expect(new Set(colors).size).toBe(6);
});

test('no label is cut, and its text has room on both sides', async ({ page }) => {
  await page.clock.setFixedTime(new Date(`${TODAY}T15:00:00Z`));
  await mockApi(page, { 'GET /calendar': () => calendar.map((d) => (d.date === '2030-03-12' ? { ...d, gym: 'Tren superior' } : d)) });
  await page.goto('/calendario');
  await expect(grid(page).locator('.callabel').first()).toBeVisible();
  const room = await grid(page).locator('.callabel').evaluateAll((labels) => labels.flatMap((el) => [...el.children].map((line) => {
    const text = document.createRange();
    text.selectNode(line.firstChild!);
    return { text: line.textContent, room: (el.getBoundingClientRect().width - text.getBoundingClientRect().width) / 2 };
  })));
  for (const one of room) expect(one.room, one.text!).toBeGreaterThanOrEqual(3);
});

test('the month summary: km run, sessions done and gym', async ({ page }) => {
  await openCalendar(page);
  const summary = page.getByRole('group', { name: 'Resumen de marzo' });
  await expect(summary).toContainText('8,2 km');
  await expect(summary).toContainText('1 de 3');
  await expect(summary).toContainText('1 de 2');
});

test('a run to do opens its sheet: detail, watch, treadmill, move and chat', async ({ page }) => {
  await openCalendar(page);
  await page.getByRole('button', { name: 'Running: 5 × 3 min a ritmo 5K' }).click();
  const sheet = page.getByRole('dialog', { name: '5 × 3 min a ritmo 5K' });
  await expect(sheet.getByRole('button', { name: 'Mandar al reloj' })).toBeVisible();
  await expect(sheet.getByRole('tab', { name: 'Cinta' })).toBeVisible();
  await expect(sheet.getByRole('button', { name: 'Chatear sobre esto' })).toBeVisible();
  await sheet.getByRole('button', { name: 'Mover a otro día' }).click();
  await expect(page.getByRole('dialog', { name: 'Mover a otro día' })).toBeVisible();
});

test('a gym day to do opens the routine with the last weight used and the last time', async ({ page }) => {
  await openCalendar(page, '2030-03-12');
  await page.getByRole('button', { name: 'Gimnasio: Pierna' }).click();
  const sheet = page.getByRole('dialog', { name: 'Pierna · por hacer' });
  await expect(sheet.getByRole('row', { name: /Sentadilla/ })).toContainText('65 kg');
  await expect(sheet.getByRole('row', { name: /Curl femoral/ })).toContainText('40 kg');
  await expect(sheet).toContainText('Última vez: 5 mar');
});

test('a gym day done opens the real session with every set', async ({ page }) => {
  await openCalendar(page, '2030-03-05');
  await page.getByRole('button', { name: 'Gimnasio: Pierna' }).click();
  const sheet = page.getByRole('dialog', { name: /^Pierna · 5 mar/ });
  await expect(sheet).toContainText('Sentadilla');
  await expect(sheet).toContainText('récord');
});

test.describe('today, the past and the months around', () => {
  test('today wears the accent, in bold, and is named as today', async ({ page }) => {
    await openCalendar(page);
    const todayNumber = grid(page).locator('.calday.now b');
    await expect(todayNumber).toHaveText('6');
    const [color, accent] = await Promise.all([
      todayNumber.evaluate((el) => getComputedStyle(el).color),
      page.evaluate(() => { const s = document.createElement('i'); s.style.color = 'var(--accent)'; document.body.append(s); const c = getComputedStyle(s).color; s.remove(); return c; }),
    ]);
    expect(color).toBe(accent);
    await expect(todayNumber).toHaveCSS('font-weight', '600');
    await expect(grid(page).locator('[aria-current=date]')).toHaveCount(1);
  });

  test('the next month already has its sessions when you get there, without waiting for its request', async ({ page }) => {
    await page.clock.setFixedTime(new Date(`${TODAY}T15:00:00Z`));
    const asked: string[] = [];
    let hang = false;
    const april = [{ date: '2030-04-08', run: { id: 'a8', date: '2030-04-08', kind: 'long', title: 'Larga', status: 'planned', main: [] }, gym: null, done: { runs: [], gym: false }, alerts: [], moveOptions: [] }];
    await mockApi(page, {
      'GET /calendar': (route) => {
        const from = new URL(route.request().url()).searchParams.get('from')!;
        asked.push(from);
        if (from === '2030-04-01') return hang ? new Promise(() => undefined) : april;
        return calendar;
      },
    });
    await page.goto('/calendario');
    await expect.poll(() => asked).toContain('2030-04-01');
    hang = true;
    await page.getByRole('button', { name: 'Mes siguiente' }).click();
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Abril');
    await expect(grid(page).getByRole('button', { name: /8 abr.*corrida planificada/i })).toBeVisible();
  });

  test('a month whose data has not arrived shows a loading skeleton, never an empty month', async ({ page }) => {
    await page.clock.setFixedTime(new Date(`${TODAY}T15:00:00Z`));
    await mockApi(page, { 'GET /calendar': () => new Promise(() => undefined) });
    await page.goto('/calendario');
    await expect(page.getByRole('status', { name: 'Cargando el mes' })).toBeVisible();
  });

  test('a short legend names the marks', async ({ page }) => {
    await openCalendar(page);
    const legend = page.getByRole('list', { name: 'Referencias del calendario' });
    for (const name of ['Suave', 'Larga', 'Calidad', 'Test', 'Gimnasio', 'Hecho', 'Por hacer', 'Salteado']) await expect(legend).toContainText(name);
  });

  test('the summary counts until today and says how many are left', async ({ page }) => {
    await openCalendar(page);
    const summary = page.getByRole('group', { name: 'Resumen de marzo' });
    await expect(summary).toContainText('1 de 3');
    await expect(summary).toContainText('hasta hoy');
  });

  test('the summary says how many sessions are left in the month, when there are any', async ({ page }) => {
    await page.clock.setFixedTime(new Date(`${TODAY}T15:00:00Z`));
    const run = calendar.find((d) => d.run)!.run!;
    const next = { ...calendar[0]!, date: '2030-03-20', run: { ...run, id: 'r20', date: '2030-03-20', status: 'planned' }, done: { runs: [], gym: false } };
    await mockApi(page, { 'GET /calendar': () => [...calendar.filter((d) => d.date !== next.date), next] });
    await page.goto('/calendario');
    await expect(page.getByRole('group', { name: 'Resumen de marzo' })).toContainText('1 sesión en lo que queda del mes');
  });
});
