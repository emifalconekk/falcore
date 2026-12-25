import { expect, test, type Page } from '@playwright/test';
import { mockApi, today, TODAY } from './fixtures';

const lastRun = { ...today.lastRun, threadId: null, analyzed: false, verdict: null };
const cards = { 'GET /settings': () => ({ aiUsdThisMonth: 0, aiConfigured: true, todayCards: ['lastRun'] }) };

async function openLastRun(page: Page, run: object, posted: unknown[]) {
  await page.clock.setFixedTime(new Date(`${TODAY}T15:00:00Z`));
  await mockApi(page, {
    ...cards,
    'GET /today': () => ({ ...today, lastRun: run }),
    'POST /activities/a0/chat': (_r, body) => { posted.push(body); return { id: 't9' }; },
  });
  await page.goto('/');
}

test('a run not analyzed yet offers Analizar with an optional note, and Charlar sobre esto', async ({ page }) => {
  const posted: unknown[] = [];
  await openLastRun(page, lastRun, posted);
  await expect(page.getByRole('button', { name: 'Última corrida' })).toContainText('Sin analizar');
  await page.getByRole('button', { name: 'Última corrida' }).click();
  const sheet = page.getByRole('dialog', { name: 'Rodaje suave' });
  await sheet.getByRole('textbox', { name: 'Aclaración (opcional)' }).fill('Iba con dolor de gemelo');
  await sheet.getByRole('button', { name: 'Analizar' }).click();
  await expect(page).toHaveURL(/\/chat\/t9$/);
  expect(posted).toEqual([{ analyze: true, note: 'Iba con dolor de gemelo' }]);
});

test('Charlar sobre esto goes to the same chat, without analyzing', async ({ page }) => {
  const posted: unknown[] = [];
  await openLastRun(page, lastRun, posted);
  await page.getByRole('button', { name: 'Última corrida' }).click();
  await page.getByRole('dialog', { name: 'Rodaje suave' }).getByRole('button', { name: 'Charlar sobre esto' }).click();
  await expect(page).toHaveURL(/\/chat\/t9$/);
  expect(posted).toEqual([{}]);
});

test('an analyzed run shows its verdict in one line and Ver análisis', async ({ page }) => {
  const posted: unknown[] = [];
  await openLastRun(page, { ...lastRun, threadId: 't9', analyzed: true, verdict: 'Bien hecha: FC en zona todo el rato.' }, posted);
  await expect(page.getByRole('button', { name: 'Última corrida' })).toContainText('Bien hecha: FC en zona todo el rato.');
  await page.getByRole('button', { name: 'Última corrida' }).click();
  await page.getByRole('dialog', { name: 'Rodaje suave' }).getByRole('button', { name: 'Ver análisis' }).click();
  await expect(page).toHaveURL(/\/chat\/t9$/);
});

test('a run outside the plan has its chat from the Calendar', async ({ page }) => {
  const posted: unknown[] = [];
  await page.clock.setFixedTime(new Date(`${TODAY}T15:00:00Z`));
  await mockApi(page, {
    'GET /calendar': () => [{ date: TODAY, run: null, gym: null, done: { runs: [{ id: 'x7', name: 'Cinta suave 30 min' }], gym: false }, alerts: [], moveOptions: [] }],
    'POST /activities/x7/chat': (_r, body) => { posted.push(body); return { id: 't9' }; },
  });
  await page.goto(`/calendario?dia=${TODAY}`);
  await page.getByRole('group', { name: 'Corrida extra: Cinta suave 30 min' }).getByRole('button', { name: 'Charlar sobre esto' }).click();
  await expect(page).toHaveURL(/\/chat\/t9$/);
  expect(posted).toEqual([{}]);
});

test('a planned session already run chats in its run chat', async ({ page }) => {
  const posted: unknown[] = [];
  await page.clock.setFixedTime(new Date(`${TODAY}T15:00:00Z`));
  await mockApi(page, { 'POST /activities/a4/chat': (_r, body) => { posted.push(body); return { id: 't9' }; } });
  await page.goto('/calendario?dia=2030-03-04');
  await page.getByRole('button', { name: 'Running: Suave 45 min' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Chatear sobre esto' }).click();
  await expect(page).toHaveURL(/\/chat\/t9$/);
  expect(posted).toEqual([{}]);
});

test('leaving the app while the analysis is being written asks for a notice', async ({ page }) => {
  let waiting = 0;
  let finish = () => {};
  const written = new Promise<void>((resolve) => { finish = resolve; });
  await page.clock.setFixedTime(new Date(`${TODAY}T15:00:00Z`));
  await mockApi(page, {
    ...cards,
    'GET /today': () => ({ ...today, lastRun }),
    'POST /activities/a0/wait': () => { waiting += 1; return { ok: true }; },
    'POST /activities/a0/chat': async () => { await written; return { id: 't9' }; },
  });
  await page.goto('/');
  const leave = () => page.evaluate(() => {
    Object.defineProperty(document, 'visibilityState', { value: 'hidden', configurable: true });
    document.dispatchEvent(new Event('visibilitychange'));
  });
  await leave();
  await page.getByRole('button', { name: 'Última corrida' }).click();
  await page.getByRole('dialog', { name: 'Rodaje suave' }).getByRole('button', { name: 'Analizar' }).click();
  await leave();
  await expect.poll(() => waiting).toBe(1);
  finish();
  await expect(page).toHaveURL(/\/chat\/t9$/);
  await leave();
  expect(waiting).toBe(1);
});
