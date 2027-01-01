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

test('each run is a circle with its km: full when done, an outline to do, dashed with a cross when skipped', async ({ page }) => {
  await page.clock.setFixedTime(new Date(`${TODAY}T15:00:00Z`));
  await mockApi(page, { 'GET /calendar': () => calendar.map((d) => (d.run && d.date === TODAY ? { ...d, run: { ...d.run, km: 6.6 } } : d)) });
  await page.goto('/calendario');
  const day = (name: RegExp) => page.getByRole('button', { name });
  const done = day(/^Lunes 4 mar/).locator('.calrun');
  await expect(done).toHaveText('8');
  await expect(done).toHaveClass(/done/);
  const todo = day(/^Miércoles 6 mar, corrida planificada/).locator('.calrun');
  await expect(todo).toHaveText('7');
  await expect(todo).toHaveCSS('background-color', 'rgba(0, 0, 0, 0)');
  const missed = day(/^Sábado 2 mar, corrida salteada/).locator('.calrun');
  await expect(missed).toHaveCSS('border-top-style', 'dashed');
  await expect(missed.locator('svg')).toHaveCount(1);
});

test('a test has its own mark, a double ring, and its own words', async ({ page }) => {
  await page.clock.setFixedTime(new Date(`${TODAY}T15:00:00Z`));
  const run = calendar.find((d) => d.run)!.run!;
  const day = (date: string, kind: string, status: string) => ({ ...calendar[0]!, date, run: { ...run, id: date, date, kind, status }, gym: null, done: { runs: [], gym: false } });
  await mockApi(page, { 'GET /calendar': () => [day('2030-03-02', 'test', 'missed'), day('2030-03-04', 'test', 'done'), day('2030-03-20', 'test', 'planned'), day('2030-03-21', 'quality', 'planned')] });
  await page.goto('/calendario');
  const mark = (name: RegExp) => page.getByRole('button', { name }).locator('.calrun');
  for (const name of [/^Sábado 2 mar, test salteado/, /^Lunes 4 mar, test hecho/, /^Miércoles 20 mar, test planificado/]) await expect(mark(name)).not.toHaveCSS('outline-style', 'none');
  await expect(mark(/^Jueves 21 mar, corrida planificada/)).toHaveCSS('outline-style', 'none');
  await expect(page.getByRole('list', { name: 'Referencias del calendario' })).toContainText('Test');
});

test('the gym is a dot under the run: full when done, an outline to do', async ({ page }) => {
  await openCalendar(page);
  const dot = (name: RegExp) => page.getByRole('button', { name }).locator('.calgym');
  await expect(dot(/^Martes 5 mar, gimnasio hecho/)).toHaveClass(/done/);
  await expect(dot(/^Martes 12 mar, gimnasio planificado/)).toHaveClass(/todo/);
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
    for (const name of ['Hecha', 'Falta', 'Calidad', 'Gimnasio']) await expect(legend).toContainText(name);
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
