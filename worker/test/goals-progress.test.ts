import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { buildProgress } from '../src/views/progress';
import { freshDb } from './helpers/db';
import { day, run, seedActivities, seedDays, seedGoal, seedProfile } from './helpers/seed';

const TODAY = '2030-03-06';
let ctx: Awaited<ReturnType<typeof freshDb>>;

beforeAll(async () => {
  ctx = await freshDb();
  await seedProfile(ctx.db);
  await seedGoal(ctx.db, { kind: 'race', distance_m: 5000, target_s: 1320, date: '2030-05-01', surface: 'street' });
  await seedGoal(ctx.db, { kind: 'race', distance_m: 10000, target_s: 2700, date: '2030-06-01', surface: 'street' });
  await seedActivities(ctx.db, [
    run('a1', '2030-02-10', { distance_m: 5000, duration_s: 1315, surface: 'street' }),
    run('a2', '2030-02-20', { distance_m: 10000, duration_s: 3100, surface: 'street' }),
    run('a3', '2030-03-01', { distance_m: 8000, duration_s: 2700, surface: 'street' }),
  ]);
  await ctx.db.prepare("INSERT INTO sleep_goals (kind, target) VALUES ('hours', '7')").run();
  await seedDays(ctx.db, [
    day('2030-03-04', { sleep_seconds: 8 * 3600 }),
    day('2030-03-05', { sleep_seconds: 6 * 3600 }),
    day('2030-03-06', { sleep_seconds: 7.5 * 3600 }),
  ]);
});
afterAll(async () => { await ctx.dispose(); });

describe('goals in Progress', () => {
  it('a race goal: predicted time today, days left, its attempts, and when it was reached', async () => {
    const { races } = await buildProgress(ctx.db, TODAY);
    const fiveK = races.find((r) => r.distanceM === 5000)!;
    expect(fiveK).toMatchObject({ daysLeft: 56, attempts: [{ date: '2030-02-10', timeSec: 1315 }], achievedOn: '2030-02-10' });
    const tenK = races.find((r) => r.distanceM === 10000)!;
    expect(tenK).toMatchObject({ achievedOn: null, attempts: [{ date: '2030-02-20', timeSec: 3100 }] });
    expect(tenK.predictedSec).toBeGreaterThan(0);
    expect(tenK).toHaveProperty('reachOn');
  });

  it('a sleep goal: the week, and night by night what happened', async () => {
    const [hours] = (await buildProgress(ctx.db, TODAY)).sleepGoals;
    expect(hours).toMatchObject({ kind: 'hours', target: 7, progress: { met: 2, nights: 3, streak: 1 } });
    expect(hours!.history.slice(-3)).toEqual([
      { date: '2030-03-04', met: true, value: 8 },
      { date: '2030-03-05', met: false, value: 6 },
      { date: '2030-03-06', met: true, value: 7.5 },
    ]);
  });
});
