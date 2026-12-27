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

  test('the sleep sheet shows last night', async ({ page }) => {
    await mockApi(page);
    await page.goto('/');
    await page.getByRole('button', { name: 'Sueño', exact: true }).click();
    const sheet = page.getByRole('dialog', { name: 'Sueño de anoche' });
    await expect(sheet.getByText('00:40 → 07:10')).toBeVisible();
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
    await expect(sheet.getByRole('img', { name: /HRV del último mes/ })).toBeVisible();
    await expect(sheet.getByText('14 de 14')).toBeVisible();
    await expect(sheet.getByText('+7 ms')).toBeVisible();
  });

  test('resting HR: two weeks and the lowest day', async ({ page }) => {
    const sheet = await open(page, 'FC en reposo', 'FC en reposo de hoy');
    await expect(sheet.getByRole('img', { name: /FC en reposo del último mes/ })).toBeVisible();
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
    await mockApi(page, { 'GET /activities/a19': () => ({ activity: { id: 'a19', date: '2030-02-14', sport: 'run', surface: 'street', name: 'Rodaje 20', distanceKm: 8, durationMin: 48, paceSecPerKm: 360, avgHr: 140, load: 80, threadId: 't9' }, tempC: null, aerobicTe: null, vdot: null, series: null, hr: null, threadId: 't9', analyzed: false }), 'POST /activities/a19/chat': () => ({ id: 't9' }) });
    await page.goto('/actividades');
    const row = page.getByRole('button', { name: /Rodaje 20/ });
    await row.scrollIntoViewIfNeeded();
    const y = await page.evaluate(() => window.scrollY);
    expect(y).toBeGreaterThan(300);
    await row.click();
    await page.getByRole('dialog', { name: 'Rodaje 20' }).getByRole('button', { name: 'Ir al chat' }).click();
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
    await mockApi(page, { 'GET /sleep': (route) => (fail ? route.fulfill({ status: 500, json: {} }) : { ...{}, lastNight: null, week: [], averages: { score: null, hours: null, hrv: null, bedtime: null, wake: null }, month: [], ranges: { hrv: null, restingHr: null }, regularity: null, training: { hrv: { points: [], byScore: { verdict: 'few', groups: [] } }, afterTraining: { byDay: { verdict: 'few', groups: [] }, byHour: { verdict: 'few', groups: [] } }, inRuns: { easyHr: { verdict: 'few', groups: [] } } }, goals: [] }) });
    await page.goto('/sueno');
    await expect(page.getByText('No se pudo cargar')).toBeVisible();
    fail = false;
    await page.getByRole('button', { name: 'Reintentar' }).click();
    await expect(page.getByText('Últimos 7 días')).toBeVisible();
  });

  test('a save that fails says so', async ({ page }) => {
    await mockApi(page, { 'POST /memory': (route) => route.fulfill({ status: 500, json: {} }) });
    await page.goto('/ajustes/memoria');
    await page.getByRole('textbox', { name: 'Nuevo recuerdo' }).fill('Tomo melatonina');
    await page.getByRole('button', { name: 'Agregar' }).click();
    await expect(page.getByRole('status')).toHaveText(/No se pudo guardar/);
  });

  test('Settings has no calorie phase', async ({ page }) => {
    await mockApi(page);
    await page.goto('/ajustes');
    await expect(page.getByText('Gasto del mes')).toBeVisible();
    await expect(page.getByText(/Fase de calorías/)).toHaveCount(0);
  });

  test('deleting a goal can be undone', async ({ page }) => {
    const posted: unknown[] = [];
    await mockApi(page, { 'DELETE /goals/1': () => ({ ok: true }), 'POST /goals': (_r, body) => { posted.push(body); return { id: 3 }; } });
    await page.goto('/ajustes/metas');
    await page.getByRole('button', { name: 'Borrar meta 5K sub-22' }).click();
    await page.getByRole('button', { name: 'Deshacer' }).click();
    await expect.poll(() => posted).toEqual([{ kind: 'race', distanceM: 5000, targetSec: 1320, date: '2030-05-01', surface: 'street' }]);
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

  test('sync says so when Garmin failed, instead of up to date', async ({ page }) => {
    await mockApi(page, { 'POST /sync': () => ({ garmin: 'error: boom', openGym: 1, weather: 1 }) });
    await page.goto('/');
    await page.getByRole('button', { name: /Sincronizar Garmin/ }).click();
    await expect(page.getByText('Garmin no se pudo sincronizar. Probá de nuevo en un rato.')).toBeVisible();
    await expect(page.getByText('Datos de Garmin al día.')).toHaveCount(0);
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
      // The new chat replaces this address as soon as it starts: listen before tapping.
      const opened = page.waitForURL(new RegExp(`/chat/nueva\\?pedido=${topic}$`));
      await page.getByRole('dialog', { name: sheet }).getByRole('button', { name: 'Chatear sobre esto' }).click();
      await opened;
    });
  }
});

test.describe('editing Today in place, like the iPhone home screen', () => {
  async function editing(page: Page, puts: unknown[] = []) {
    await mockApi(page, { 'PUT /settings/today-cards': (_r, body) => { puts.push(body); return { ok: true }; } });
    await page.goto('/');
    await page.getByRole('button', { name: 'Editar Hoy' }).click();
    await expect(page.getByRole('button', { name: 'Listo' })).toBeVisible();
  }
  const card = (page: Page, key: string) => page.locator(`[data-card="${key}"]`);

  test('removes a card with its minus and leaves with Listo', async ({ page }) => {
    const puts: unknown[] = [];
    await editing(page, puts);
    await page.getByRole('button', { name: 'Quitar HRV' }).click();
    await expect(card(page, 'hrv')).toHaveCount(0);
    await expect.poll(() => puts.at(-1)).toEqual({ cards: ['run', 'vdot', 'sueno', 'battery', 'fc', 'gym', 'calories'] });
    await page.getByRole('button', { name: 'Listo' }).click();
    await expect(page.getByRole('button', { name: 'Editar Hoy' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Quitar Sueño' })).toHaveCount(0);
  });

  test('adds a card from the gallery', async ({ page }) => {
    const puts: unknown[] = [];
    await editing(page, puts);
    await page.getByRole('button', { name: 'Agregar tarjeta' }).click();
    const gallery = page.getByRole('dialog', { name: 'Agregar a Hoy' });
    await expect(gallery.getByText('Lo que corriste y lo que falta de la semana')).toBeVisible();
    await gallery.getByRole('button', { name: 'Agregar Semana' }).click();
    await expect(gallery).toBeHidden();
    await expect(card(page, 'week')).toBeVisible();
    await expect.poll(() => (puts.at(-1) as { cards: string[] }).cards.at(-1)).toBe('week');
  });

  test('drags a card to a new place', async ({ page }) => {
    const puts: unknown[] = [];
    await editing(page, puts);
    const from = (await card(page, 'calories').boundingBox())!;
    const to = (await card(page, 'gym').boundingBox())!;
    await page.mouse.move(from.x + from.width / 2, from.y + 20);
    await page.mouse.down();
    await page.mouse.move(to.x + to.width / 2, to.y + to.height / 2, { steps: 12 });
    await page.mouse.up();
    await expect.poll(() => puts.at(-1)).toEqual({ cards: ['run', 'vdot', 'sueno', 'battery', 'hrv', 'fc', 'calories', 'gym'] });
  });

  test('a long press on a card starts editing, without opening it', async ({ page }) => {
    await mockApi(page);
    await page.goto('/');
    await card(page, 'sueno').scrollIntoViewIfNeeded();
    const box = (await card(page, 'sueno').boundingBox())!;
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
    await page.mouse.down();
    await page.waitForTimeout(700);
    await page.mouse.up();
    await expect(page.getByRole('button', { name: 'Listo' })).toBeVisible();
    await expect(page.getByRole('dialog')).toHaveCount(0);
  });

  test('while editing, a tap does not open the card', async ({ page }) => {
    await editing(page);
    await card(page, 'hrv').click();
    await expect(page.getByRole('dialog')).toHaveCount(0);
  });

  test('arrow keys move the focused card, for keyboards and screen readers', async ({ page }) => {
    const puts: unknown[] = [];
    await editing(page, puts);
    await card(page, 'calories').focus();
    await page.keyboard.press('ArrowUp');
    await expect.poll(() => puts.at(-1)).toEqual({ cards: ['run', 'vdot', 'sueno', 'battery', 'hrv', 'fc', 'calories', 'gym'] });
    await expect(page.getByRole('status').filter({ hasText: 'Calorías, lugar 7 de 8' })).toBeAttached();
  });

  test('Escape and the back button leave editing', async ({ page }) => {
    await editing(page);
    await page.keyboard.press('Escape');
    await expect(page.getByRole('button', { name: 'Editar Hoy' })).toBeVisible();
    await page.getByRole('button', { name: 'Editar Hoy' }).click();
    await page.goBack();
    await expect(page.getByRole('button', { name: 'Listo' })).toHaveCount(0);
  });
});

test.describe('the optional cards and their sheets', () => {
  const withCards = (cards: string[]) => ({ 'GET /settings': () => ({ aiUsdThisMonth: 0, aiConfigured: true, todayCards: cards }) });
  async function open(page: Page, cards: string[], name: string, sheet: string, extra = {}) {
    await mockApi(page, { ...withCards(cards), ...extra });
    await page.goto('/');
    await page.getByRole('button', { name, exact: true }).click();
    return page.getByRole('dialog', { name: sheet });
  }

  test('Semana: runs done of planned and km', async ({ page }) => {
    const sheet = await open(page, ['week'], 'Semana', 'Tu semana');
    await expect(sheet.getByText('1 de 3')).toBeVisible();
    await expect(sheet.getByText('13 km', { exact: true })).toBeVisible();
    await expect(sheet.getByRole('img', { name: /Km por día/ })).toBeVisible();
  });

  test('Última corrida: pace, heart rate and effort', async ({ page }) => {
    const sheet = await open(page, ['lastRun'], 'Última corrida', 'Rodaje suave');
    await expect(sheet.getByText('6:00/km')).toBeVisible();
    await expect(sheet.getByText('141 lpm')).toBeVisible();
  });

  test('Próxima carrera: days left and the VDOT gap', async ({ page }) => {
    const sheet = await open(page, ['race'], 'Próxima carrera', '5K sub-22');
    await expect(sheet.getByText('56 días')).toBeVisible();
    await expect(sheet.getByText('faltan 4,4 de VDOT')).toBeVisible();
  });

  test('Peso: trend and the change in 30 days', async ({ page }) => {
    const sheet = await open(page, ['weight'], 'Peso', 'Tu peso');
    await expect(sheet.getByText('−1,7 kg')).toBeVisible();
    await expect(sheet.getByRole('img', { name: /Peso del último mes/ })).toBeVisible();
  });

  test('Calorías opens its own sheet with two weeks against the goal', async ({ page }) => {
    const sheet = await open(page, ['calories'], 'Calorías quemadas', 'Calorías de hoy');
    await expect(sheet.getByRole('img', { name: /Calorías de las últimas 2 semanas/ })).toBeVisible();
  });
});

test.describe('the sheets go deeper when you pull them up', () => {
  async function open(page: Page, card: string, sheet: string, extra = {}) {
    await mockApi(page, extra);
    await page.goto('/');
    await page.getByRole('button', { name: card, exact: true }).click();
    return page.getByRole('dialog', { name: sheet });
  }

  test('Sueño: stages night by night and how regular your schedule is', async ({ page }) => {
    const sheet = await open(page, 'Sueño', 'Sueño de anoche');
    await expect(sheet.getByRole('img', { name: /Fases de las últimas 2 semanas/ })).toBeVisible();
    await expect(sheet.getByRole('img', { name: /Horarios de las últimas 2 semanas/ })).toBeVisible();
  });

  test('Body Battery: how much it charges after sleeping well', async ({ page }) => {
    const sheet = await open(page, 'Body Battery', 'Body Battery de hoy');
    await expect(sheet.getByText('Después de dormir bien')).toBeVisible();
    await expect(sheet.getByText('+70', { exact: true })).toBeVisible();
  });

  test('HRV: your seven-day average next to each night', async ({ page }) => {
    const sheet = await open(page, 'HRV', 'HRV de hoy');
    await expect(sheet.getByText('Promedio de 7 días', { exact: true }).first()).toBeVisible();
    await expect(sheet.getByText('Mejor noche')).toBeVisible();
  });

  test('VDOT: its trend and your training paces', async ({ page }) => {
    const progress = {
      running: {
        vdot: 40.2, vdotSeries: [{ date: '2030-01-10', vdot: 38.9 }, { date: '2030-02-20', vdot: 39.6 }, { date: '2030-03-05', vdot: 40.2 }],
        load: [], predictions: [], paceAt145: [], kmPerWeek: [], longRunCapKm: null,
        paces: [{ label: 'Suave', street: '6:10–6:40', treadmill: '9,5 km/h', hr: '130–145' }],
      },
      gym: { streak: 0, perWeek: [], recent: [] }, goals: [],
    };
    const sheet = await open(page, 'VDOT', 'Tu VDOT hoy', { 'GET /progress': () => progress });
    await expect(sheet.getByRole('img', { name: /VDOT del último mes/ })).toBeVisible();
    await expect(sheet.getByText('6:10–6:40')).toBeVisible();
  });
});

test.describe('a saved layout', () => {
  test('keeps the layout after a reload', async ({ page }) => {
    await mockApi(page, { 'GET /settings': () => ({ aiUsdThisMonth: 0, aiConfigured: true, todayCards: ['load', 'hrv'] }) });
    await page.goto('/');
    await expect(page.getByRole('button', { name: 'Carga', exact: true })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Sueño', exact: true })).toHaveCount(0);
  });

  test('the training load card explains its ratio', async ({ page }) => {
    await mockApi(page, { 'GET /settings': () => ({ aiUsdThisMonth: 0, aiConfigured: true, todayCards: ['load'] }) });
    await page.goto('/');
    await page.getByRole('button', { name: 'Carga', exact: true }).click();
    await expect(page.getByRole('dialog', { name: 'Tu carga de entrenamiento' }).getByText('En zona')).toBeVisible();
  });
});

