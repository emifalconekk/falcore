import { expect, test, type Page } from '@playwright/test';
import { mockApi, TODAY } from './fixtures';

test.beforeEach(async ({ page }) => {
  await page.clock.setFixedTime(new Date(`${TODAY}T15:00:00Z`));
});

const h1 = (page: Page) => page.getByRole('heading', { level: 1 });
const tabs = (page: Page) => page.getByRole('navigation', { name: 'Secciones' });

test.describe('Today cards open a sheet', () => {
  for (const [card, sheet] of [['Sueño', 'Sueño de anoche'], ['HRV', 'HRV de hoy'], ['FC en reposo', 'FC en reposo de hoy'], ['Body Battery', 'Body Battery de hoy'], ['VDOT', 'Tu VDOT hoy']] as const) {
    test(`${card} opens "${sheet}" and stays on Today`, async ({ page }) => {
      await mockApi(page);
      await page.goto('/');
      await page.getByRole('button', { name: card, exact: true }).click();
      await expect(page.getByRole('dialog', { name: sheet })).toBeVisible();
      await expect(h1(page)).toHaveText('Hoy');
      await expect(tabs(page).getByRole('link', { name: 'Hoy' })).toHaveAttribute('aria-current', 'page');
    });
  }

  test('the sleep sheet shows last night against the plan', async ({ page }) => {
    await mockApi(page);
    await page.goto('/');
    await page.getByRole('button', { name: 'Sueño', exact: true }).click();
    const sheet = page.getByRole('dialog', { name: 'Sueño de anoche' });
    await expect(sheet.getByText('00:40 → 07:10')).toBeVisible();
    await expect(sheet.getByText('Plan: acostarte 00:30')).toBeVisible();
  });

  test('the HRV sheet reads today against the range', async ({ page }) => {
    await mockApi(page);
    await page.goto('/');
    await page.getByRole('button', { name: 'HRV', exact: true }).click();
    await expect(page.getByRole('dialog', { name: 'HRV de hoy' }).getByText('Dentro de tu rango')).toBeVisible();
  });
});

test.describe('the sheets bring what the card does not show', () => {
  async function open(page: Page, card: string, sheet: string) {
    await mockApi(page);
    await page.goto('/');
    await page.getByRole('button', { name: card, exact: true }).click();
    return page.getByRole('dialog', { name: sheet });
  }

  test('HRV: two weeks, nights in range and the change against last week', async ({ page }) => {
    const sheet = await open(page, 'HRV', 'HRV de hoy');
    await expect(sheet.getByRole('img', { name: /HRV de las últimas 2 semanas/ })).toBeVisible();
    await expect(sheet.getByText('14 de 14')).toBeVisible();
    await expect(sheet.getByText('+7 ms')).toBeVisible();
  });

  test('resting HR: two weeks and the lowest day', async ({ page }) => {
    const sheet = await open(page, 'FC en reposo', 'FC en reposo de hoy');
    await expect(sheet.getByRole('img', { name: /FC en reposo de las últimas 2 semanas/ })).toBeVisible();
    await expect(sheet.getByText('48 lpm', { exact: true })).toBeVisible();
  });

  test('Body Battery: what it charged overnight and its lowest', async ({ page }) => {
    const sheet = await open(page, 'Body Battery', 'Body Battery de hoy');
    await expect(sheet.getByText('+68')).toBeVisible();
    await expect(sheet.getByRole('img', { name: /Body Battery de las últimas 2 semanas/ })).toBeVisible();
  });

  test('Sleep: two weeks of scores and when you fell asleep', async ({ page }) => {
    const sheet = await open(page, 'Sueño', 'Sueño de anoche');
    await expect(sheet.getByText('23:50 a 01:30')).toBeVisible();
  });
});

test.describe('the sheet', () => {
  async function openSleep(page: Page) {
    await mockApi(page);
    await page.goto('/');
    await page.getByRole('button', { name: 'Sueño', exact: true }).click();
    return page.getByRole('dialog', { name: 'Sueño de anoche' });
  }

  test('closes with its button and gives focus back to the card', async ({ page }) => {
    const sheet = await openSleep(page);
    await sheet.getByRole('button', { name: 'Cerrar' }).click();
    await expect(sheet).toBeHidden();
    await expect(page.getByRole('button', { name: 'Sueño', exact: true })).toBeFocused();
  });

  test('closes with Escape and keeps focus inside while open', async ({ page }) => {
    const sheet = await openSleep(page);
    await expect(sheet.getByRole('button', { name: 'Cerrar' })).toBeFocused();
    for (let i = 0; i < 5; i++) await page.keyboard.press('Tab');
    expect(await sheet.evaluate((el) => el.contains(document.activeElement))).toBe(true);
    await page.keyboard.press('Escape');
    await expect(sheet).toBeHidden();
  });

  test('closes with the browser back and leaves Today in place', async ({ page }) => {
    const sheet = await openSleep(page);
    await page.goBack();
    await expect(sheet).toBeHidden();
    await expect(h1(page)).toHaveText('Hoy');
  });

  test('closes when dragged down by its handle', async ({ page }) => {
    const sheet = await openSleep(page);
    const handle = sheet.getByTestId('sheet-grab');
    await handle.hover(); // waits until the slide-up animation is over
    const box = (await handle.boundingBox())!;
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
    await page.mouse.down();
    await page.mouse.move(box.x + box.width / 2, box.y + 250, { steps: 8 });
    await page.mouse.up();
    await expect(sheet).toBeHidden();
  });

  test('opens at half height and grows when dragged up', async ({ page }) => {
    const sheet = await openSleep(page);
    const handle = sheet.getByTestId('sheet-grab');
    await handle.hover();
    const before = (await sheet.boundingBox())!.height;
    const viewport = page.viewportSize()!.height;
    expect(before).toBeLessThan(viewport * 0.65);
    const box = (await handle.boundingBox())!;
    await page.mouse.move(box.x + box.width / 2, box.y + 10);
    await page.mouse.down();
    await page.mouse.move(box.x + box.width / 2, box.y - 250, { steps: 8 });
    await page.mouse.up();
    await expect.poll(async () => (await sheet.boundingBox())!.height).toBeGreaterThan(before + 100);
    await expect(sheet).toBeVisible();
  });

  test('a deep link opens it over Today', async ({ page }) => {
    await mockApi(page);
    await page.goto('/?detalle=hrv');
    await expect(page.getByRole('dialog', { name: 'HRV de hoy' })).toBeVisible();
    await page.getByRole('button', { name: 'Cerrar' }).click();
    await expect(page).toHaveURL(/\/$/);
  });
});

test.describe('navigation', () => {
  test('back after a deep link goes to the parent screen', async ({ page }) => {
    await mockApi(page);
    await page.goto('/actividades');
    await page.getByRole('button', { name: 'Atrás' }).click();
    await expect(h1(page)).toHaveText('Progreso');
  });

  for (const [path, tab] of [['/ajustes', 'Hoy'], ['/ajustes/metas', 'Hoy'], ['/actividades', 'Progreso'], ['/chat/t9', 'Chat']] as const) {
    test(`${path} keeps the ${tab} tab marked`, async ({ page }) => {
      await mockApi(page);
      await page.goto(path);
      await expect(tabs(page).getByRole('link', { name: tab, exact: true })).toHaveClass(/on/);
    });
  }

  test('the current tab takes an inner screen back to its root', async ({ page }) => {
    await mockApi(page);
    await page.goto('/actividades');
    await tabs(page).getByRole('link', { name: 'Progreso' }).click();
    await expect(h1(page)).toHaveText('Progreso');
  });

  test('tapping the current tab scrolls to the top', async ({ page }) => {
    await mockApi(page);
    await page.goto('/actividades');
    await page.evaluate(() => window.scrollTo(0, 800));
    await page.goto('/progreso');
    await page.evaluate(() => window.scrollTo(0, 400));
    await tabs(page).getByRole('link', { name: 'Progreso' }).click();
    await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(0);
  });

  test('a new screen starts at the top and back restores the scroll', async ({ page }) => {
    await mockApi(page);
    await page.goto('/actividades');
    const row = page.getByRole('link', { name: /Rodaje 20/ });
    await row.scrollIntoViewIfNeeded();
    const y = await page.evaluate(() => window.scrollY);
    expect(y).toBeGreaterThan(300);
    await row.click();
    await expect(h1(page)).toHaveText('Rodaje 20');
    expect(await page.evaluate(() => window.scrollY)).toBe(0);
    await page.goBack();
    await expect.poll(() => page.evaluate(() => window.scrollY)).toBeGreaterThan(y - 5);
  });

  test('goals are edited from Settings only', async ({ page }) => {
    await mockApi(page);
    await page.goto('/progreso?ver=metas');
    await expect(page.getByText('5K sub-22')).toBeVisible();
    await expect(page.getByRole('link', { name: 'Editar metas' })).toHaveCount(0);
  });

  test('Progress keeps its panel in the address', async ({ page }) => {
    await mockApi(page);
    await page.goto('/progreso');
    await page.getByRole('tab', { name: 'Gimnasio' }).click();
    await expect(page).toHaveURL(/ver=gimnasio/);
    await page.reload();
    await expect(page.getByRole('tab', { name: 'Gimnasio' })).toHaveAttribute('aria-selected', 'true');
  });

  test('Calendar keeps the selected day in the address', async ({ page }) => {
    await mockApi(page);
    await page.goto('/calendario');
    await page.getByRole('button', { name: /^Viernes 8 mar/ }).click();
    await expect(page).toHaveURL(/dia=2030-03-08/);
    await page.reload();
    await expect(page.getByRole('button', { name: /^Viernes 8 mar/ })).toHaveAttribute('aria-pressed', 'true');
  });
});

test.describe('touch and feedback', () => {
  for (const path of ['/', '/calendario', '/progreso', '/ajustes', '/ajustes/metas']) {
    test(`every control on ${path} is at least 44 px tall`, async ({ page }) => {
      await mockApi(page);
      await page.goto(path);
      await expect(h1(page)).toBeVisible();
      await page.waitForLoadState('networkidle');
      const small = await page.evaluate(() =>
        [...document.querySelectorAll<HTMLElement>('main button, main a, main input, main [role=tab], main [role=radio]')]
          .filter((el) => el.offsetParent !== null)
          .filter((el) => el.getBoundingClientRect().height < 44)
          .map((el) => el.getAttribute('aria-label') ?? el.textContent?.trim()),
      );
      expect(small).toEqual([]);
    });
  }

  test('segmented controls work from the keyboard', async ({ page }) => {
    await mockApi(page);
    await page.goto('/');
    await page.getByRole('tab', { name: 'Cinta' }).focus();
    await page.keyboard.press('Enter');
    await expect(page.getByRole('tab', { name: 'Cinta' })).toHaveAttribute('aria-selected', 'true');
  });

  test('calendar days say their status in words', async ({ page }) => {
    await mockApi(page);
    await page.goto('/calendario');
    await expect(page.getByRole('button', { name: 'Miércoles 6 mar, corrida planificada' })).toBeVisible();
  });

  test('a screen that fails to load offers a retry that works', async ({ page }) => {
    let fail = true;
    await mockApi(page, { 'GET /sleep': (route) => (fail ? route.fulfill({ status: 500, json: {} }) : { ...{}, lastNight: null, week: [], averages: { score: null, hours: null, hrv: null, bedtime: null, wake: null }, schedule: { wake: '08:00', bedtime: '00:30', phoneDown: '00:00', reachedGoal: false }, streaks: { wake: 0, score: 0 }, hrvByScore: { good: null, poor: null } }) });
    await page.goto('/sueno');
    await expect(page.getByText('No se pudo cargar')).toBeVisible();
    fail = false;
    await page.getByRole('button', { name: 'Reintentar' }).click();
    await expect(page.getByText('Plan de horario')).toBeVisible();
  });

  test('a save that fails says so', async ({ page }) => {
    await mockApi(page, { 'PUT /settings/calorie-phase': (route) => route.fulfill({ status: 500, json: {} }) });
    await page.goto('/ajustes');
    await page.getByRole('radio', { name: 'Bajar' }).click();
    await expect(page.getByRole('status')).toHaveText(/No se pudo guardar/);
  });

  test('deleting a goal can be undone', async ({ page }) => {
    const posted: unknown[] = [];
    await mockApi(page, { 'DELETE /goals/1': () => ({ ok: true }), 'POST /goals': (_r, body) => { posted.push(body); return { id: 3 }; } });
    await page.goto('/ajustes/metas');
    await page.getByRole('button', { name: 'Borrar meta 5K sub-22' }).click();
    await page.getByRole('button', { name: 'Deshacer' }).click();
    await expect.poll(() => posted).toEqual([{ kind: 'race', distanceM: 5000, targetSec: 1320, date: '2030-05-01', surface: 'street', wakeTime: null }]);
  });

  test('sync says it is working while it runs', async ({ page }) => {
    let release!: () => void;
    await mockApi(page, { 'POST /sync': () => new Promise((resolve) => { release = () => resolve({ ok: true }); }) });
    await page.goto('/');
    const chip = page.getByRole('button', { name: /Sincronizar Garmin/ });
    await chip.click();
    await expect(chip).toHaveAttribute('aria-busy', 'true');
    await expect(chip).toBeDisabled();
    release();
    await expect(chip).not.toHaveAttribute('aria-busy', 'true');
  });
});

test.describe('every Today sheet leads to the coach', () => {
  for (const [card, sheet, topic] of [
    ['HRV', 'HRV de hoy', 'hrv'], ['FC en reposo', 'FC en reposo de hoy', 'fc'], ['Body Battery', 'Body Battery de hoy', 'battery'],
    ['Sueño', 'Sueño de anoche', 'sueno'], ['VDOT', 'Tu VDOT hoy', 'vdot'],
  ] as const) {
    test(`${card}: "Chatear sobre esto" opens a chat about it`, async ({ page }) => {
      await mockApi(page);
      await page.goto('/');
      await page.getByRole('button', { name: card, exact: true }).click();
      await page.getByRole('dialog', { name: sheet }).getByRole('button', { name: 'Chatear sobre esto' }).click();
      await expect(page).toHaveURL(new RegExp(`/chat/nueva\\?pedido=${topic}$`));
    });
  }
});

test.describe('editing Today', () => {
  async function edit(page: Page, puts: unknown[] = []) {
    await mockApi(page, { 'PUT /settings/today-cards': (_r, body) => { puts.push(body); return { ok: true }; } });
    await page.goto('/');
    await page.getByRole('button', { name: 'Editar Hoy' }).click();
    return page.getByRole('dialog', { name: 'Editar Hoy' });
  }

  test('removes a card, adds another and saves the order', async ({ page }) => {
    const puts: unknown[] = [];
    const sheet = await edit(page, puts);
    await sheet.getByRole('button', { name: 'Quitar HRV' }).click();
    await sheet.getByRole('button', { name: 'Agregar Pasos' }).click();
    await sheet.getByRole('button', { name: 'Cerrar' }).click();
    await expect(page.getByRole('button', { name: 'HRV', exact: true })).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Pasos', exact: true })).toBeVisible();
    await expect.poll(() => puts.at(-1)).toEqual({ cards: ['run', 'vdot', 'sueno', 'battery', 'fc', 'gym', 'calories', 'steps'] });
  });

  test('moves a card up', async ({ page }) => {
    const puts: unknown[] = [];
    const sheet = await edit(page, puts);
    await sheet.getByRole('button', { name: 'Subir Calorías' }).click();
    await expect.poll(() => puts.at(-1)).toEqual({ cards: ['run', 'vdot', 'sueno', 'battery', 'hrv', 'fc', 'calories', 'gym'] });
  });

  test('keeps the layout after a reload', async ({ page }) => {
    await mockApi(page, { 'GET /settings': () => ({ caloriePhase: 'maintain', aiUsdThisMonth: 0, aiConfigured: true, todayCards: ['load', 'hrv'] }) });
    await page.goto('/');
    await expect(page.getByRole('button', { name: 'Carga', exact: true })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Sueño', exact: true })).toHaveCount(0);
  });

  test('the training load card explains its ratio', async ({ page }) => {
    await mockApi(page, { 'GET /settings': () => ({ caloriePhase: 'maintain', aiUsdThisMonth: 0, aiConfigured: true, todayCards: ['load'] }) });
    await page.goto('/');
    await page.getByRole('button', { name: 'Carga', exact: true }).click();
    await expect(page.getByRole('dialog', { name: 'Tu carga de entrenamiento' }).getByText('En zona')).toBeVisible();
  });
});

