import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { buildSeries } from '../src/views/series';
import { freshDb } from './helpers/db';
import { day, run, seedActivities, seedDays, seedProfile } from './helpers/seed';

let ctx: Awaited<ReturnType<typeof freshDb>>;
const TODAY = '2030-03-06'; // a Wednesday

beforeAll(async () => {
  ctx = await freshDb();
  const db = ctx.db;
  await seedProfile(db);
  await seedDays(db, [
    day('2030-01-15', { hrv_last_night: 40 }),
    day('2030-03-04', { hrv_last_night: 50, hrv_balanced_low: 45, hrv_balanced_high: 65, resting_hr: 52, steps: 8000, sleep_score: 80 }),
    day(TODAY, { hrv_last_night: 60, hrv_balanced_low: 45, hrv_balanced_high: 65, resting_hr: 50, steps: 10000, sleep_score: 70 }),
  ]);
  await seedActivities(db, [
    run('a1', '2030-03-04', { distance_m: 8000 }),
    run('a2', TODAY, { distance_m: 5000 }),
    run('w1', TODAY, { sport: 'walk', distance_m: 3000 }),
  ]);
  await db.prepare('INSERT INTO weights (date, kg) VALUES (?, ?), (?, ?)').bind('2030-03-01', 80, TODAY, 79).run();
});
afterAll(async () => { await ctx.dispose(); });

describe('buildSeries', () => {
  it('reads a daily metric day by day, with its band', async () => {
    const { points } = await buildSeries(ctx.db, 'hrv', 'week', TODAY);
    expect(points).toHaveLength(7);
    expect(points.at(-1)).toEqual({ date: TODAY, value: 60, low: 45, high: 65 });
    expect(points.at(-2)!.value).toBeNull();
  });

  it('groups the year by week', async () => {
    const { points } = await buildSeries(ctx.db, 'restingHr', 'year', TODAY);
    expect(points.at(-1)).toMatchObject({ date: '2030-03-04', value: 51 });
  });

  it('adds up the km of runs only', async () => {
    const week = await buildSeries(ctx.db, 'km', 'week', TODAY);
    expect(week.points.at(-1)!.value).toBe(5);
    const year = await buildSeries(ctx.db, 'km', 'year', TODAY);
    expect(year.points.at(-1)!.value).toBe(13);
  });

  it('starts the history at the first synced day', async () => {
    const { points } = await buildSeries(ctx.db, 'hrv', 'all', TODAY);
    expect(points[0]).toMatchObject({ date: '2030-01-14', value: 40 });
  });

  it('reads steps, sleep score and weight', async () => {
    expect((await buildSeries(ctx.db, 'steps', 'week', TODAY)).points.at(-1)!.value).toBe(10000);
    expect((await buildSeries(ctx.db, 'sleepScore', 'year', TODAY)).points.at(-1)!.value).toBe(75);
    const weight = await buildSeries(ctx.db, 'weight', 'week', TODAY);
    expect(weight.points.map((p) => p.value).filter((v) => v !== null)).toEqual([80, 79]);
  });

  it('gives the VDOT each day from the runs up to that day', async () => {
    const { points } = await buildSeries(ctx.db, 'vdot', 'week', TODAY);
    expect(points[0]!.value).toBeNull();
    expect(points.at(-1)!.value).toBeGreaterThan(40);
  });
});
