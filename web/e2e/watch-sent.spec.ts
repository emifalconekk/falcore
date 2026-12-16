import { expect, test, type Page } from '@playwright/test';
import { mockApi, session, today, TODAY } from './fixtures';

async function openToday(page: Page, watch: object | null, posted: unknown[]) {
  await page.clock.setFixedTime(new Date(`${TODAY}T15:00:00Z`));
  await mockApi(page, {
    'GET /today': () => ({ ...today, upcoming: { ...today.upcoming, alerts: [], session: { ...session, watch } } }),
    'POST /plan/sessions/s1/watch': (_r, body) => { posted.push(body); return { workoutId: 9 }; },
  });
  await page.goto('/');
}

const card = (page: Page) => page.locator('.card', { hasText: session.title });

test('after sending, the card says it is on the watch instead of offering to send', async ({ page }) => {
  const posted: unknown[] = [];
  await openToday(page, null, posted);
  await card(page).getByRole('tab', { name: 'Cinta' }).click();
  await card(page).getByRole('button', { name: 'Mandar al reloj' }).click();
  await expect(card(page)).toContainText('En el reloj · Cinta');
  await expect(card(page).getByRole('button', { name: /Mandar al reloj|Volver a mandar/ })).toHaveCount(0);
  expect(posted).toEqual([{ surface: 'treadmill' }]);
});

test('a session sent earlier opens on the version sent, already on the watch', async ({ page }) => {
  await openToday(page, { surface: 'treadmill', current: true }, []);
  await expect(card(page).getByRole('tab', { name: 'Cinta' })).toHaveAttribute('aria-selected', 'true');
  await expect(card(page)).toContainText('En el reloj · Cinta');
});

test('a session changed since it was sent offers Volver a mandar', async ({ page }) => {
  const posted: unknown[] = [];
  await openToday(page, { surface: 'treadmill', current: false }, posted);
  await card(page).getByRole('button', { name: 'Volver a mandar' }).click();
  await expect(card(page)).toContainText('En el reloj · Cinta');
  expect(posted).toEqual([{ surface: 'treadmill' }]);
});

test('picking the other version offers Volver a mandar', async ({ page }) => {
  await openToday(page, { surface: 'treadmill', current: true }, []);
  await card(page).getByRole('tab', { name: 'Calle' }).click();
  await expect(card(page).getByRole('button', { name: 'Volver a mandar' })).toBeVisible();
});
