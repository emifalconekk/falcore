import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { buildToday } from '../src/views/today';
import { freshDb } from './helpers/db';
import { day, run, seedActivities, seedDays, seedProfile } from './helpers/seed';

const TODAY = '2030-03-06';
let ctx: Awaited<ReturnType<typeof freshDb>>;
beforeAll(async () => {
  ctx = await freshDb();
  await seedProfile(ctx.db);
  await seedDays(ctx.db, [day(TODAY, { calories_total: 2400, calories_active: 700 })]);
  await seedActivities(ctx.db, [
    run('r1', TODAY, { name: 'Rodaje 8K', calories: 520 }),
    { ...run('g1', TODAY, { name: 'Push', calories: 180 }), sport: 'strength' },
    run('old', '2030-03-05', { name: 'Ayer', calories: 400 }),
  ]);
});
afterAll(async () => { await ctx.dispose(); });

describe('calories burned today', () => {
  it('lists what each of today\'s activities burned, biggest first, and nothing from other days', async () => {
    expect((await buildToday(ctx.db, TODAY)).caloriesByActivity).toEqual([
      { name: 'Rodaje 8K', sport: 'run', kcal: 520 },
      { name: 'Push', sport: 'strength', kcal: 180 },
    ]);
  });
});
