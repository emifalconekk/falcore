import { beforeAll, expect, it } from 'vitest';
import { runTool } from '../src/coach/tools';
import { watchSent } from '../src/sync/watch-sent';
import { useDb } from './helpers/db';
import { day, run, seedActivities, seedDays, seedPlan } from './helpers/seed';

const ctx = useDb();
const RANGE = { from: '2030-03-01', to: '2030-03-06' };
const ask = async <T,>(tool: string, range = RANGE) => JSON.parse((await runTool(ctx.db, tool, range)).content) as T;

beforeAll(async () => {
  await seedDays(ctx.db, [day('2030-03-05', {
    sleep_score: 81, sleep_seconds: 27000, deep_seconds: 5400, awake_count: 2, hrv_last_night: 62, hrv_balanced_low: 50, hrv_balanced_high: 70, steps: 9000,
    sleep_levels: JSON.stringify([{ start: '23:00', end: '23:40', stage: 'light' }]), training_status: null,
  })]);
  await seedActivities(ctx.db, [run('r1', '2030-03-05', { avg_hr: 156.0517094, temp_c: null, rpe: 0 })]);
  const main = [{ kind: 'run' as const, minutes: 40 }];
  await seedPlan(ctx.db, [
    { id: 'p1', date: '2030-03-06', kind: 'easy', title: 'Suave', main },
    { id: 'p2', date: '2030-03-05', kind: 'easy', title: 'Movida', main },
  ]);
  const sentFor = (id: string, date: string) =>
    ctx.db.prepare('UPDATE plan_sessions SET watch_workout_id = 9, watch_sent = ? WHERE id = ?').bind(watchSent({ date, detail: JSON.stringify(main) }, 'street'), id).run();
  await sentFor('p1', '2030-03-06');
  await sentFor('p2', '2030-03-04');
  await ctx.db.prepare("INSERT INTO gym_sessions (id, date, name, sets, exercises, entries, prs) VALUES ('g1', '2030-03-04', 'Empuje', 12, '[]', '[{\"id\":\"press\",\"sets\":[]},{\"id\":\"remo\",\"sets\":[]}]', '[\"press\"]')").run();
});

it('the days keep every reading and leave out the night piece by piece, the sync and what is empty', async () => {
  const [d] = await ask<Record<string, unknown>[]>('get_days');
  expect(d).toMatchObject({ date: '2030-03-05', sleep_score: 81, sleep_seconds: 27000, deep_seconds: 5400, awake_count: 2, hrv_last_night: 62, hrv_balanced_low: 50, hrv_balanced_high: 70, steps: 9000 });
  for (const gone of ['sleep_levels', 'synced_at', 'training_status']) expect(d).not.toHaveProperty(gone);
});

it('one night asked alone brings its stages with their times', async () => {
  const [d] = await ask<Record<string, unknown>[]>('get_days', { from: '2030-03-05', to: '2030-03-05' });
  expect(d!.sleep_levels).toEqual([{ start: '23:00', end: '23:40', stage: 'light' }]);
});

it('the activities round their readings, keep a zero and leave out what is empty', async () => {
  const [a] = await ask<Record<string, unknown>[]>('get_activities');
  expect(a).toMatchObject({ id: 'r1', avg_hr: 156.1, rpe: 0 });
  expect(a).not.toHaveProperty('temp_c');
});

it('the plan keeps the steps and says what is on the watch; the sets of the gym stay in get_gym', async () => {
  const { runs, gym } = await ask<{ runs: Record<string, unknown>[]; gym: Record<string, unknown>[] }>('get_plan');
  const planned = runs.find((r) => r.id === 'p1');
  expect(planned).toMatchObject({ status: 'planned', steps: [{ kind: 'run', minutes: 40 }], on_watch: { surface: 'street', current: true } });
  for (const gone of ['watch_sent', 'watch_workout_id', 'detail']) expect(planned).not.toHaveProperty(gone);
  expect(gym[0]).toMatchObject({ date: '2030-03-04', name: 'Empuje', sets: 12 });
  expect(gym[0]).not.toHaveProperty('entries');
});

it('a run moved after it was sent says the watch has the old version', async () => {
  const { runs } = await ask<{ runs: Record<string, unknown>[] }>('get_plan');
  expect(runs.find((r) => r.id === 'p2')).toMatchObject({ on_watch: { surface: 'street', current: false } });
});

it('the gym marks the exercises with a record that day', async () => {
  const [session] = await ask<{ exercises: Record<string, unknown>[] }[]>('get_gym');
  expect(session!.exercises[0]).toMatchObject({ id: 'press', record: true });
  expect(session!.exercises[1]).not.toHaveProperty('record');
});
