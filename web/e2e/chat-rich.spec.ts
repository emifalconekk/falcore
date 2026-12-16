import { expect, test, type Page } from '@playwright/test';
import { mockApi, TODAY } from './fixtures';

type Part = Record<string, unknown>;
const thread = (parts: Part[], coach = { state: 'ok', resetsOn: null }) => ({
  id: 't7', title: 'Series 6×800', coach,
  messages: [
    { id: 1, role: 'user', text: '¿Cómo salió?', parts: [{ kind: 'text', text: '¿Cómo salió?' }], at: '' },
    { id: 2, role: 'assistant', text: '', parts, at: '' },
  ],
});

async function open(page: Page, parts: Part[], overrides: Parameters<typeof mockApi>[1] = {}, coach?: { state: string; resetsOn: string | null }) {
  await page.clock.setFixedTime(new Date(`${TODAY}T15:00:00Z`));
  await mockApi(page, { 'GET /threads/t7': () => thread(parts, coach as never), ...overrides });
  await page.goto('/chat/t7');
  await expect(page.getByText('¿Cómo salió?')).toBeVisible();
}

test('the coach text shows its format, never the raw marks', async ({ page }) => {
  await open(page, [{ kind: 'text', text: '**Veredicto:** buena sesión.\n\n### Qué cambia\n- El jueves, 8 km.\n- El sábado, igual.\n\n| # | Ritmo |\n|---|---|\n| 1 | 4:02 |' }]);
  const reply = page.locator('.bub.bot');
  await expect(reply.locator('strong')).toHaveText('Veredicto:');
  await expect(reply.getByRole('heading', { name: 'Qué cambia' })).toBeVisible();
  await expect(reply.getByRole('listitem')).toHaveText(['El jueves, 8 km.', 'El sábado, igual.']);
  await expect(reply).not.toContainText('**');
  await expect(reply).not.toContainText('###');
  await expect(reply).not.toContainText('|');
});

test('panel blocks draw from the data, and a missing one says so', async ({ page }) => {
  await open(page, [
    { kind: 'text', text: 'Así viene.' },
    { kind: 'block', block: { type: 'trend', metric: 'vdot', title: 'VDOT · último mes', unit: '', points: [{ date: '2030-03-04', value: 46.1 }, { date: '2030-03-05', value: 46.6 }, { date: TODAY, value: 47.3 }] } },
    { kind: 'block', block: { type: 'forecast', title: 'Jueves 7 · por hora', hours: [{ time: '2030-03-07T07:00', tempC: 18, dewC: 12 }, { time: '2030-03-07T08:00', tempC: 19, dewC: 13 }, { time: '2030-03-07T13:00', tempC: 27, dewC: 19 }], best: '2030-03-07T07:00' } },
    { kind: 'block', block: { type: 'night', title: 'Fases de la noche del 5 mar', stages: { deep: 1, light: 4, rem: 1.5, awake: 0.5 } } },
    { kind: 'block', block: { type: 'similar', title: 'Comparada con 2 parecidas', runs: [
      { date: '2030-03-05', km: 10.5, paceSec: 314, avgHr: 144, tempC: 21, current: true },
      { date: '2030-03-01', km: 11, paceSec: 320, avgHr: 146, tempC: null, current: false },
    ] } },
    { kind: 'block', block: { type: 'week', title: 'Semana del 4 mar al 10 mar', days: [
      { date: '2030-03-04', run: 'done', gym: true }, { date: '2030-03-05', run: null, gym: true }, { date: '2030-03-06', run: 'missed', gym: false },
      { date: '2030-03-07', run: 'planned', gym: false }, { date: '2030-03-08', run: null, gym: false }, { date: '2030-03-09', run: null, gym: false }, { date: '2030-03-10', run: null, gym: false },
    ], runs: { done: 1, planned: 3 }, gym: 2, vdot: { from: 46.9, to: 47.3 }, sleepHours: 7.05 } },
    { kind: 'missing', text: 'No se pudo armar ese bloque.' },
  ]);
  await expect(page.getByRole('img', { name: /VDOT · último mes/ })).toBeVisible();
  await expect(page.getByRole('img', { name: /Jueves 7 · por hora.*mejor hora 07:00/ })).toBeVisible();
  await expect(page.getByRole('img', { name: /Fases de la noche del 5 mar/ })).toBeVisible();
  const similar = page.getByRole('table', { name: 'Comparada con 2 parecidas' });
  await expect(similar.getByRole('row')).toHaveCount(3);
  await expect(similar.getByRole('row').nth(1)).toContainText('5:14');
  await expect(page.getByText('46,9 → 47,3')).toBeVisible();
  await expect(page.getByText('No se pudo armar ese bloque.')).toBeVisible();
});

test('an action runs only when tapped, and shows how it went', async ({ page }) => {
  const sent: unknown[] = [];
  await open(page, [
    { kind: 'action', action: { type: 'move', sessionId: 's1', from: '2030-03-07', to: '2030-03-08', title: 'Rodaje 8 km', state: 'pending' } },
    { kind: 'action', action: { type: 'watch', sessionId: 's2', surface: 'treadmill', title: 'Series 6×800 · jue 7 mar', state: 'pending' } },
    { kind: 'action', action: { type: 'move', sessionId: 's3', from: '2030-03-09', to: '2030-03-10', title: 'Fondo 18 km', state: 'pending' } },
  ], {
    'POST /threads/t7/messages/2/actions/0': (_r, body) => { sent.push(['0', body]); return { state: 'done' }; },
    'POST /threads/t7/messages/2/actions/1': (_r, body) => { sent.push(['1', body]); return { state: sent.length > 2 ? 'done' : 'failed' }; },
    'POST /threads/t7/messages/2/actions/2': (_r, body) => { sent.push(['2', body]); return { state: 'dismissed' }; },
  });
  const move = page.getByRole('group', { name: 'Mover Rodaje 8 km' });
  await expect(move).toContainText('jue 7 mar → vie 8 mar');
  await move.getByRole('button', { name: 'Mover' }).click();
  await expect(move).toContainText('Movida al vie 8 mar');

  const watch = page.getByRole('group', { name: 'Mandar al reloj Series 6×800 · jue 7 mar' });
  await watch.getByRole('button', { name: 'Mandar versión cinta' }).click();
  await expect(watch).toContainText('No se pudo mandar al reloj');
  await watch.getByRole('button', { name: 'Reintentar' }).click();
  await expect(watch).toContainText('En el reloj');

  await page.getByRole('group', { name: 'Mover Fondo 18 km' }).getByRole('button', { name: 'No' }).click();
  await expect(page.getByRole('group', { name: 'Mover Fondo 18 km' })).toContainText('Descartado · el plan sigue igual');
  expect(sent).toEqual([['0', { decision: 'apply' }], ['1', { decision: 'apply' }], ['1', { decision: 'apply' }], ['2', { decision: 'dismiss' }]]);
});

test('a memory note shows small, without interrupting', async ({ page }) => {
  await open(page, [{ kind: 'text', text: 'Anotado.' }, { kind: 'note', text: 'Guardado en tu memoria: molestia en el gemelo derecho' }]);
  const note = page.getByRole('note');
  await expect(note).toContainText('Guardado en tu memoria: molestia en el gemelo derecho');
  await expect(note.getByRole('link', { name: 'Ver o editar' })).toHaveAttribute('href', '/ajustes/memoria');
});

test.describe('system notices', () => {
  test('cheap model and spending cap', async ({ page }) => {
    await open(page, [{ kind: 'text', text: 'Hola.' }], {}, { state: 'cheap', resetsOn: '2030-04-01' });
    await expect(page.getByRole('status').filter({ hasText: 'modelo barato' })).toContainText('hasta el 1/4');
    await mockApi(page, { 'GET /threads/t7': () => thread([{ kind: 'text', text: 'Hola.' }], { state: 'capped', resetsOn: '2030-04-01' } as never) });
    await page.reload();
    await expect(page.getByRole('alert').filter({ hasText: 'tope' })).toContainText('El coach vuelve el 1/4');
    await expect(page.getByRole('textbox', { name: 'Mensaje' })).toBeDisabled();
  });

  test('AI not connected says where to fix it', async ({ page }) => {
    await open(page, [{ kind: 'text', text: 'Hola.' }], {}, { state: 'offline', resetsOn: null });
    await expect(page.getByRole('alert')).toContainText('El coach no está conectado: falta la clave de la IA en el servidor.');
  });

  test('while the coach writes you wait, and a message that did not arrive stays with Reintentar', async ({ page }) => {
    let tries = 0;
    let release: () => void = () => {};
    await open(page, [{ kind: 'text', text: 'Hola.' }], {
      'POST /threads/t7/messages': async (route) => {
        tries += 1;
        if (tries === 1) return route.fulfill({ status: 502, json: {} });
        await new Promise<void>((r) => { release = r; });
        return { text: 'Dale.' };
      },
    });
    const box = page.getByRole('textbox', { name: 'Mensaje' });
    await box.fill('¿Y si llueve?');
    await page.getByRole('button', { name: 'Enviar' }).click();
    await expect(page.getByText('No llegó')).toBeVisible();
    await expect(page.locator('.bub.me').filter({ hasText: '¿Y si llueve?' })).toBeVisible();
    await expect(box).toHaveValue('');
    await page.getByRole('button', { name: 'Reintentar' }).click();
    await expect(box).toHaveAttribute('placeholder', 'Esperá la respuesta');
    await expect(box).toBeDisabled();
    release();
    await expect(box).toBeEnabled();
  });
});
