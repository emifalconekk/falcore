import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { buildToday } from '../src/views/today';
import { freshDb } from './helpers/db';
import { day, run, seedActivities, seedDays, seedPlan, seedProfile } from './helpers/seed';

let ctx: Awaited<ReturnType<typeof freshDb>>;
const THURSDAY = '2030-03-07'; // week of Monday 2030-03-04

beforeAll(async () => {
  ctx = await freshDb();
  const db = ctx.db;
  await seedProfile(db);
  await seedDays(db, [day(THURSDAY, {
    sleep_seconds: 7 * 3600, deep_seconds: 3600, rem_seconds: 5400, light_seconds: 12600, awake_seconds: 1200,
    sleep_start: '2030-03-06T23:40:00', sleep_end: '2030-03-07T07:10:00', calories_total: 2300, calories_active: 600, hrv_weekly: 66,
  })]);
  await seedActivities(db, [
    run('old', '2030-03-01'),
    run('mon', '2030-03-04', { distance_m: 8000 }),
    run('wed', '2030-03-06', { name: 'Rodaje suave', distance_m: 5000, duration_s: 1800, avg_hr: 138, training_load: 55, aerobic_te: 2.8, effective_vdot: 43 }),
  ]);
  await seedPlan(db, [
    { id: 'p-mon', date: '2030-03-04', kind: 'easy', title: 'Suave', main: [] },
    { id: 'p-thu', date: THURSDAY, kind: 'quality', title: 'Series', main: [] },
  ]);
  await db.prepare("UPDATE plan_sessions SET status = 'done' WHERE id = 'p-mon'").run();
  await db.batch([
    db.prepare("INSERT INTO weights (date, kg) VALUES ('2030-01-20', 80)"),
    db.prepare("INSERT INTO weights (date, kg) VALUES ('2030-03-05', 77.5)"),
  ]);
});
afterAll(async () => { await ctx.dispose(); });

describe('buildToday, data for the optional cards', () => {
  it('lays out this week from Monday to Sunday with plan status and km run', async () => {
    const { week } = await buildToday(ctx.db, THURSDAY);
    expect(week).toHaveLength(7);
    expect(week[0]).toEqual({ date: '2030-03-04', kind: 'easy', status: 'done', km: 8 });
    expect(week[2]).toEqual({ date: '2030-03-06', kind: null, status: null, km: 5 });
    expect(week[3]).toMatchObject({ date: THURSDAY, kind: 'quality', status: 'planned' });
  });

  it('sends the last run with pace and effort', async () => {
    const { lastRun } = await buildToday(ctx.db, THURSDAY);
    expect(lastRun).toMatchObject({ id: 'wed', date: '2030-03-06', name: 'Rodaje suave', km: 5, durationSec: 1800, paceSecPerKm: 360, avgHr: 138, load: 55, aerobicTe: 2.8, vdot: 43 });
  });

  it('sends the weight log, oldest first', async () => {
    const { weight } = await buildToday(ctx.db, THURSDAY);
    expect(weight).toEqual([{ date: '2030-01-20', kg: 80 }, { date: '2030-03-05', kg: 77.5 }]);
  });

  it('adds sleep stages, wake time and calories to each day of the history', async () => {
    const last = (await buildToday(ctx.db, THURSDAY)).history.at(-1);
    expect(last).toMatchObject({ deepHours: 1, remHours: 1.5, lightHours: 3.5, awakeHours: 1 / 3, wake: '07:10', bedtime: '23:40', calories: 2300, caloriesActive: 600, hrvWeekly: 66 });
  });
});
