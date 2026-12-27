import { expect, test } from '@playwright/test';
import { mockApi, TODAY } from './fixtures';

const goal = (id: number, label: string) => ({ id, kind: 'race', label, date: '2030-05-01', distanceM: 5000, targetSec: 1320, surface: 'street', vdotNeeded: 44.6, vdotNow: 40.2, progress: 0.4 });

test('a deleted goal folds away and one that comes back opens its place', async ({ page }) => {
  let goals = [goal(1, '5K sub-22'), goal(2, '10K sub-46')];
  await mockApi(page, {
    'GET /goals': () => goals,
    'DELETE /goals/1': () => { goals = [goals[1]!]; return { ok: true }; },
    'POST /goals': () => { goals = [goal(3, '5K sub-22'), ...goals]; return { id: 3 }; },
  });
  await page.goto('/ajustes/metas');
  const rows = page.locator('.row-slot');
  await expect(rows).toHaveCount(2);
  await expect(page.locator('.row-slot.entering')).toHaveCount(0); // what was there does not animate
  await page.getByRole('button', { name: 'Borrar meta 5K sub-22' }).click();
  await expect(page.locator('.row-slot.leaving')).toHaveCount(1);
  await expect(page.locator('.row-slot.leaving')).toHaveAttribute('inert', '');
  await expect(rows).toHaveCount(1);
  await page.getByRole('button', { name: 'Deshacer' }).click();
  await expect(page.locator('.row-slot.entering')).toContainText('5K sub-22');
  await expect(page.getByRole('button', { name: 'Borrar meta 5K sub-22' })).toBeVisible();
});

const chats = [
  { id: 'a', title: 'Fondo del sábado', kind: 'free', updatedAt: `${TODAY}T12:00:00Z`, pinned: false, unread: false, preview: null },
  { id: 'b', title: 'Mi HRV', kind: 'free', updatedAt: `${TODAY}T11:00:00Z`, pinned: false, unread: false, preview: null },
];

test('undoing while the chat is still folding brings it straight back', async ({ page }) => {
  await mockApi(page, { 'GET /threads': () => chats });
  await page.goto('/chat');
  const row = page.locator('.row-slot .row-slot', { hasText: 'Mi HRV' });
  await expect(row).toHaveCount(1);
  await page.getByRole('button', { name: 'Borrar: Mi HRV' }).dispatchEvent('click');
  await expect(row).toHaveClass(/leaving/);
  await page.getByRole('button', { name: 'Deshacer' }).dispatchEvent('click');
  await expect(row).not.toHaveClass(/leaving/);
  await page.waitForTimeout(600); // longer than the fold
  await expect(page.getByRole('link', { name: /Mi HRV/ })).toBeVisible();
});

test('searching filters at once, without folding rows on every letter', async ({ page }) => {
  await mockApi(page, { 'GET /threads': () => chats });
  await page.goto('/chat');
  await page.getByRole('button', { name: 'Buscar' }).click();
  await page.getByLabel('Buscar charlas').fill('hrv');
  await expect(page.getByRole('link', { name: /Mi HRV/ })).toBeVisible();
  await expect(page.locator('.row-slot:is(.leaving,.entering)')).toHaveCount(0);
  await expect(page.locator('.row-slot .row-slot')).toHaveCount(1);
});

const said = (id: number, role: string, text: string) => ({ id, role, text, parts: [{ kind: 'text', text }], at: '' });

test('the spinner stays until the answer takes its place, and only the answer rises', async ({ page }) => {
  const messages = [said(1, 'user', '¿Cómo vengo?'), said(2, 'assistant', 'Venís bien.')];
  let release!: () => void;
  let asked = false;
  await mockApi(page, {
    'GET /threads/t5': async () => {
      if (asked) await new Promise<void>((resolve) => { release = resolve; });
      return { id: 't5', title: 'Charla', coach: { state: 'ok', resetsOn: null }, messages: [...messages] };
    },
    'POST /threads/t5/messages': () => { asked = true; messages.push(said(3, 'user', '¿Y mañana?'), said(4, 'assistant', 'Mañana suave.')); return { ok: true }; },
  });
  await page.goto('/chat/t5');
  await expect(page.getByText('Venís bien.')).toBeVisible();
  await expect(page.locator('.bub.arrives')).toHaveCount(0);
  await page.getByLabel('Mensaje').fill('¿Y mañana?');
  await page.getByRole('button', { name: 'Enviar' }).click();
  await expect.poll(() => typeof release).toBe('function'); // sent; the new messages are on their way
  await expect(page.getByRole('status', { name: 'El coach está escribiendo' })).toBeVisible();
  await expect(page.getByText('¿Y mañana?')).toHaveCount(1);
  release();
  await expect(page.locator('.bub.arrives.rich')).toHaveText('Mañana suave.');
  await expect(page.getByRole('status', { name: 'El coach está escribiendo' })).toHaveCount(0);
  await expect(page.getByText('¿Y mañana?')).toHaveCount(1);
});

test('the result of a proposal fades in after the tap, not when the chat opens', async ({ page }) => {
  const action = (state: string) => ({ kind: 'action', action: { type: 'gymnote', title: 'Press banca', text: 'Subí 2,5 kg', state } });
  await mockApi(page, {
    'GET /threads/t5': () => ({ id: 't5', title: 'Charla', coach: { state: 'ok', resetsOn: null }, messages: [{ id: 1, role: 'assistant', text: '', at: '', parts: [action('dismissed'), action('pending')] }] }),
    'POST /threads/t5/messages/1/actions/1': () => ({ state: 'done' }),
  });
  await page.goto('/chat/t5');
  await expect(page.getByText('Descartado · openGym sigue igual')).toBeVisible();
  await expect(page.locator('.settles')).toHaveCount(0);
  await page.getByRole('button', { name: 'Dejar la nota' }).click();
  await expect(page.locator('.settles')).toHaveText('✓ Nota en openGym');
});

test('a wrong code shakes its field every time and stays marked until it is edited', async ({ page }) => {
  await mockApi(page, {
    'GET /auth/me': () => ({ signedIn: false, passkey: false }),
    'POST /auth/login': (route) => route.fulfill({ status: 403, json: {} }),
  });
  await page.goto('/');
  const code = page.getByLabel('Código');
  await code.evaluate((el) => {
    const animate = el.animate.bind(el);
    el.animate = (...args) => { el.dataset.shakes = String(Number(el.dataset.shakes ?? 0) + 1); return animate(...args); };
  });
  await code.fill('123');
  await page.getByRole('button', { name: 'Entrar' }).click();
  await expect(code).toHaveAttribute('data-shakes', '1');
  await expect(code).toHaveAttribute('aria-invalid', 'true');
  await page.getByRole('button', { name: 'Entrar' }).click();
  await expect(code).toHaveAttribute('data-shakes', '2');
  await expect(page.getByRole('alert')).toHaveText('Código incorrecto.');
  await code.fill('1234');
  await expect(page.getByRole('alert')).toHaveCount(0);
  await expect(code).toHaveAttribute('aria-invalid', 'false');
});
