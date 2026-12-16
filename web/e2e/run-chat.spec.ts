import { expect, test, type Page } from '@playwright/test';
import { mockApi, session, today, TODAY } from './fixtures';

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
    'GET /calendar': () => [{ date: TODAY, run: null, gym: null, done: { runs: [{ id: 'x7', name: 'Cinta suave 30 min' }], gym: false } }],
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
  await mockApi(page, {
    'GET /today': () => ({ ...today, run: { ...session, status: 'done', activityId: 'a0' } }),
    'POST /activities/a0/chat': (_r, body) => { posted.push(body); return { id: 't9' }; },
  });
  await page.goto('/');
  await page.getByRole('button', { name: 'Chatear sobre esto' }).first().click();
  await expect(page).toHaveURL(/\/chat\/t9$/);
  expect(posted).toEqual([{}]);
});
