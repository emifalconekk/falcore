import { expect, test } from '@playwright/test';
import { mockApi, session, today, TODAY } from './fixtures';

test('a treadmill run shows no pace on either run card', async ({ page }) => {
  await page.clock.setFixedTime(new Date(`${TODAY}T22:00:00Z`));
  await mockApi(page, {
    'GET /settings': () => ({ aiUsdThisMonth: 0, aiConfigured: true, todayCards: ['run', 'lastRun'] }),
    'GET /today': () => ({
      ...today,
      lastRun: { ...today.lastRun, paceSecPerKm: null },
      upcoming: { day: 'today', session: { ...session, status: 'done', activityId: 'a7' }, alerts: [], moveOptions: [], finished: { km: 6.7, durationSec: 2400, paceSecPerKm: null, avgHr: 153, analyzed: false, verdict: null } },
    }),
  });
  await page.goto('/');
  await expect(page.locator('.card', { hasText: 'Entrenamiento terminado' })).toContainText('FC media');
  await expect(page.locator('.card', { hasText: 'Entrenamiento terminado' })).not.toContainText('Ritmo');
  await expect(page.getByRole('button', { name: 'Última corrida' })).not.toContainText('Ritmo');
});
