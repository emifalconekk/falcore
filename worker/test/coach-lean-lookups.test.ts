import { beforeAll, expect, it } from 'vitest';
import { runTool } from '../src/coach/tools';
import { useDb } from './helpers/db';
import { day, run, seedActivities, seedDays, seedPlan } from './helpers/seed';

const ctx = useDb();
const RANGE = { from: '2030-03-01', to: '2030-03-06' };
const ask = async <T,>(tool: string) => JSON.parse((await runTool(ctx.db, tool, RANGE)).content) as T;

beforeAll(async () => {
  await seedDays(ctx.db, [day('2030-03-05', {
    sleep_score: 81, sleep_seconds: 27000, deep_seconds: 5400, awake_count: 2, hrv_last_night: 62, hrv_balanced_low: 50, hrv_balanced_high: 70, steps: 9000,
    sleep_levels: JSON.stringify([{ start: '23:00', end: '23:40', stage: 'light' }]), training_status: null,
  })]);
  await seedActivities(ctx.db, [run('r1', '2030-03-05', { avg_hr: 156.0517094, temp_c: null, rpe: 0 })]);
  await seedPlan(ctx.db, [{ id: 'p1', date: '2030-03-06', kind: 'easy', title: 'Suave', main: [{ kind: 'run', minutes: 40 }] }]);
  await ctx.db.prepare("UPDATE plan_sessions SET watch_workout_id = 9, watch_sent = ? WHERE id = 'p1'").bind(JSON.stringify({ surface: 'street', date: '2030-03-06', detail: 'largo' })).run();
  await ctx.db.prepare("INSERT INTO gym_sessions (id, date, name, sets, exercises, entries) VALUES ('g1', '2030-03-04', 'Empuje', 12, '[]', '[{\"id\":\"press\",\"sets\":[]}]')").run();
});

it('the days keep every reading and leave out the night piece by piece, the sync and what is empty', async () => {
  const [d] = await ask<Record<string, unknown>[]>('get_days');
  expect(d).toMatchObject({ date: '2030-03-05', sleep_score: 81, sleep_seconds: 27000, deep_seconds: 5400, awake_count: 2, hrv_last_night: 62, hrv_balanced_low: 50, hrv_balanced_high: 70, steps: 9000 });
  for (const gone of ['sleep_levels', 'synced_at', 'training_status']) expect(d).not.toHaveProperty(gone);
});

it('the activities round their readings, keep a zero and leave out what is empty', async () => {
  const [a] = await ask<Record<string, unknown>[]>('get_activities');
  expect(a).toMatchObject({ id: 'r1', avg_hr: 156.1, rpe: 0 });
  expect(a).not.toHaveProperty('temp_c');
});

it('the plan keeps the steps and says what is on the watch; the sets of the gym stay in get_gym', async () => {
  const { runs, gym } = await ask<{ runs: Record<string, unknown>[]; gym: Record<string, unknown>[] }>('get_plan');
  expect(runs[0]).toMatchObject({ id: 'p1', status: 'planned', steps: [{ kind: 'run', minutes: 40 }], on_watch: 'street' });
  for (const gone of ['watch_sent', 'watch_workout_id', 'detail']) expect(runs[0]).not.toHaveProperty(gone);
  expect(gym[0]).toMatchObject({ date: '2030-03-04', name: 'Empuje', sets: 12 });
  expect(gym[0]).not.toHaveProperty('entries');
});
