import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { writeSetting } from '../src/db/profile';
import { buildToday } from '../src/views/today';
import { freshDb } from './helpers/db';
import { day, run, seedActivities, seedDays, seedGoal, seedPlan, seedProfile } from './helpers/seed';

let ctx: Awaited<ReturnType<typeof freshDb>>;
// 2030-03-07 is a Thursday; 2030-03-10 a Sunday.
const THURSDAY = '2030-03-07';

beforeAll(async () => {
  ctx = await freshDb();
  const db = ctx.db;
  await seedProfile(db);
  const history = Array.from({ length: 28 }, (_, i) => {
    const date = new Date(Date.UTC(2030, 1, 7 + i)).toISOString().slice(0, 10);
    return day(date, { calories_total: 2600, resting_hr: 50 });
  });
  await seedDays(db, [...history, day(THURSDAY, { sleep_score: 82, sleep_seconds: 7 * 3600, body_battery_high: 88, resting_hr: 48, hrv_last_night: 70, hrv_weekly: 68, hrv_balanced_low: 60, hrv_balanced_high: 80, calories_total: 2300, steps: 8400 })]);
  await seedActivities(db, [run('a1', '2030-03-01'), run('a2', '2030-03-05', { effective_vdot: 44 })]);
  await seedPlan(db, [
    { id: 'p1', date: THURSDAY, kind: 'easy', title: 'Suave 35\'', main: [{ kind: 'run', minutes: 35, hr: [125, 145] }] },
    { id: 'p2', date: '2030-03-08', kind: 'easy', title: 'Suave 30\'', main: [{ kind: 'run', minutes: 30 }] },
  ]);
  await seedGoal(db, { kind: 'race', distance_m: 5000, target_s: 1260, date: '2030-06-01', surface: 'street' });
  await writeSetting(db, 'forecast', [
    { time: `${THURSDAY}T07:00`, tempC: 22, precipProb: 0 },
    { time: `${THURSDAY}T21:00`, tempC: 18, precipProb: 10 },
    { time: `${THURSDAY}T13:00`, tempC: 10, precipProb: 0 },
  ]);
});
afterAll(async () => { await ctx.dispose(); });

describe('buildToday', () => {
  it('fills the widgets from today and the last week', async () => {
    const view = await buildToday(ctx.db, THURSDAY);
    expect(view.sync.hasToday).toBe(true);
    expect(view.widgets).toMatchObject({ sleepScore: 82, sleepHours: 7, bodyBattery: 88, restingHr: 48, hrv: 70, hrvRange: [60, 80] });
    expect(view.widgets.vdot).toBeGreaterThan(42);
    expect(view.widgets.vdot).toBeLessThan(44);
  });

  it('shows today\'s run with street and treadmill versions, and the gym day', async () => {
    const view = await buildToday(ctx.db, THURSDAY);
    expect(view.run?.title).toBe('Suave 35\'');
    expect(view.run?.treadmill[0]).toMatchObject({ kind: 'recover', minutes: 5 });
    expect(view.gym).toEqual({ name: 'Push', done: false });
  });

  it('picks the coolest allowed hour, never midday', async () => {
    expect((await buildToday(ctx.db, THURSDAY)).bestHour).toEqual({ time: '21:00', tempC: 18 });
  });

  it('suggests a walk when short of the 4-week average and tomorrow is easy', async () => {
    const view = await buildToday(ctx.db, THURSDAY);
    expect(view.calories).toEqual({ burned: 2300, goal: 2600, suggestWalk: true });
  });

  it('shows goals with the VDOT they need', async () => {
    const [goal] = (await buildToday(ctx.db, THURSDAY)).goals;
    expect(goal).toMatchObject({ label: '5K < 21:00' });
    expect(goal!.vdotNeeded).toBeCloseTo(47, 0);
  });

  it('on a rest day there is no run and no best hour; on Sunday the weekly summary appears', async () => {
    const sunday = await buildToday(ctx.db, '2030-03-10');
    expect(sunday.run).toBeNull();
    expect(sunday.bestHour).toBeNull();
    expect(sunday.weeklySummary).toEqual({ weekStart: '2030-03-04', threadId: null });
    expect((await buildToday(ctx.db, THURSDAY)).weeklySummary).toBeNull();
  });
});

describe('buildToday history', () => {
  it('sends the last 14 days for the detail sheets, oldest first', async () => {
    const view = await buildToday(ctx.db, THURSDAY);
    expect(view.history).toHaveLength(14);
    expect(view.history[0]!.date).toBe('2030-02-22');
    expect(view.history.at(-1)).toMatchObject({ date: THURSDAY, hrv: 70, hrvLow: 60, hrvHigh: 80, restingHr: 48, batteryHigh: 88, sleepScore: 82, sleepHours: 7 });
  });
});

describe('buildToday steps', () => {
  it('sends today\'s steps and keeps them in the history', async () => {
    const view = await buildToday(ctx.db, THURSDAY);
    expect(view.widgets.steps).toBe(8400);
    expect(view.history.at(-1)!.steps).toBe(8400);
  });
});

