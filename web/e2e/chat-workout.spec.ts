import { expect, test } from '@playwright/test';
import { calendar, mockApi, session, TODAY } from './fixtures';

const steps = [{ kind: 'run', minutes: 12, hr: [130, 145], note: 'trote suave de calentamiento' }, { kind: 'run', minutes: 15, hr: [155, 168], note: 'firme' }, { kind: 'run', minutes: 8, hr: [130, 145] }];
const parts = [
  { kind: 'text', text: 'Estás descansado: va un progresivo.' },
  { kind: 'action', action: { type: 'workout', title: "Progresivo 35'", workout: { date: TODAY, kind: 'quality', title: "Progresivo 35'", surface: 'street', main: steps.slice(1) }, steps, state: 'pending' } },
];

test('a run from the coach shows its steps and goes to the watch only when tapped', async ({ page }) => {
  const sent: unknown[] = [];
  await page.clock.setFixedTime(new Date(`${TODAY}T15:00:00Z`));
  await mockApi(page, {
    'GET /threads/t7': () => ({ id: 't7', title: 'Corrida de hoy', coach: { state: 'ok', resetsOn: null }, messages: [{ id: 2, role: 'assistant', text: '', parts, at: '' }] }),
    'POST /threads/t7/messages/2/actions/1': (_r, body) => { sent.push(body); return { state: 'done' }; },
  });
  await page.goto('/chat/t7');
  const card = page.getByRole('group', { name: "Corrida a medida Progresivo 35'" });
  await expect(card).toContainText('Calle · 35 min en total');
  await expect(card.getByRole('listitem')).toHaveText(["12' FC 130–145 (trote suave de calentamiento)", "15' FC 155–168 (firme)", "8' FC 130–145"]);
  await page.screenshot({ path: 'test-results/chat-workout.png' });
  await card.getByRole('button', { name: 'Mandar al reloj' }).click();
  await expect(card).toContainText('✓ En el calendario y en el reloj');
  expect(sent).toEqual([{ decision: 'apply' }]);
});

test('the calendar says a run is an extra', async ({ page }) => {
  await page.clock.setFixedTime(new Date(`${TODAY}T15:00:00Z`));
  await mockApi(page, { 'GET /calendar': () => calendar.map((d) => (d.date === TODAY ? { ...d, run: { ...session, extra: true } } : d)) });
  await page.goto('/calendario');
  await page.getByRole('button', { name: `Running: ${session.title}` }).click();
  await expect(page.getByRole('dialog')).toContainText('Running · Extra');
});
