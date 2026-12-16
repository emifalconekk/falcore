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

test('each session is a square that reads without a legend, with the km of the day', async ({ page }) => {
  await openCalendar(page);
  await expect(page.getByText('Planificada')).toHaveCount(0);
  const done = page.getByRole('button', { name: /^Lunes 4 mar/ });
  await expect(done).toContainText('✓');
  await expect(done).toContainText('8,2');
  await expect(page.getByRole('button', { name: /^Sábado 2 mar, corrida salteada/ })).toContainText('✕');
  await expect(page.getByRole('button', { name: /^Miércoles 6 mar, corrida planificada/ })).toContainText('C');
  await expect(page.getByRole('button', { name: /^Martes 5 mar, gimnasio hecho/ })).toContainText('✓');
  await expect(page.getByRole('button', { name: /^Martes 12 mar, gimnasio planificado/ })).toContainText('G');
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
  test('today has a filled accent circle and the days already gone look dimmer', async ({ page }) => {
    await openCalendar(page);
    const todayNumber = grid(page).locator('.calday.now b');
    await expect(todayNumber).toHaveText('6');
    const [bg, accent] = await Promise.all([
      todayNumber.evaluate((el) => getComputedStyle(el).backgroundColor),
      page.evaluate(() => { const s = document.createElement('i'); s.style.color = 'var(--accent)'; document.body.append(s); const c = getComputedStyle(s).color; s.remove(); return c; }),
    ]);
    expect(bg).toBe(accent);
    const past = grid(page).getByRole('button', { name: /^lunes 4 /i });
    const future = grid(page).getByRole('button', { name: /^lunes 11 /i });
    const opacity = (l: typeof past) => l.locator('b').evaluate((el) => Number(getComputedStyle(el).opacity));
    expect(await opacity(past)).toBeLessThan(await opacity(future));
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

  test('a short legend names each kind of square', async ({ page }) => {
    await openCalendar(page);
    const legend = page.getByRole('list', { name: 'Referencias del calendario' });
    for (const name of ['Calidad', 'Suave', 'Larga', 'Test', 'Gimnasio', 'Corrida extra', 'Hecha', 'Salteada']) await expect(legend).toContainText(name);
  });

  test('the summary counts until today and says how many are left', async ({ page }) => {
    await openCalendar(page);
    const summary = page.getByRole('group', { name: 'Resumen de marzo' });
    await expect(summary).toContainText('1 de 3');
    await expect(summary).toContainText('hasta hoy');
  });
});
