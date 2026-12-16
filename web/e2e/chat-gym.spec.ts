import { expect, test } from '@playwright/test';
import { mockApi, TODAY } from './fixtures';

const parts = [
  { kind: 'text', text: 'La sentadilla viene estable.' },
  { kind: 'block', block: { type: 'gym', title: 'Sentadilla · últimas sesiones', sessions: [
    { date: '2030-03-04', sets: [{ w: 62.5, r: 8 }, { w: 62.5, r: 8 }] },
    { date: '2030-02-27', sets: [{ w: 60, r: 10 }, { w: 60, r: 8 }] },
  ] } },
  { kind: 'action', action: { type: 'gymnote', exerciseId: 'sq', title: 'Sentadilla', text: 'Probá 65 kg en la primera serie.', state: 'pending' } },
];

test('a gym exercise shows its last sessions, and a proposal goes to openGym only when tapped', async ({ page }) => {
  const sent: unknown[] = [];
  await page.clock.setFixedTime(new Date(`${TODAY}T15:00:00Z`));
  await mockApi(page, {
    'GET /threads/t7': () => ({ id: 't7', title: 'Gimnasio', coach: { state: 'ok', resetsOn: null }, messages: [
      { id: 1, role: 'user', text: '¿Qué cambio en la sentadilla?', parts: [{ kind: 'text', text: '¿Qué cambio en la sentadilla?' }], at: '' },
      { id: 2, role: 'assistant', text: '', parts, at: '' },
    ] }),
    'POST /threads/t7/messages/2/actions/2': (_r, body) => { sent.push(body); return { state: 'done' }; },
  });
  await page.goto('/chat/t7');
  const table = page.getByRole('table', { name: 'Sentadilla · últimas sesiones' });
  await expect(table.getByRole('row')).toHaveCount(3);
  await expect(table).toContainText('62,5 × 8 · 62,5 × 8');
  const card = page.getByRole('group', { name: 'Nota en openGym Sentadilla' });
  await expect(card).toContainText('Probá 65 kg en la primera serie.');
  await expect(card).toContainText('El peso lo cambiás vos en openGym.');
  await card.getByRole('button', { name: 'Dejar la nota' }).click();
  await expect(card).toContainText('✓ Nota en openGym');
  expect(sent).toEqual([{ decision: 'apply' }]);
});
