import { beforeAll, expect, it } from 'vitest';
import { buildProgress } from '../src/views/progress';
import { buildToday } from '../src/views/today';
import { useDb } from './helpers/db';
import { hardLaps, run, seedActivities, seedPlan, seedProfile } from './helpers/seed';

const TODAY = '2030-03-06';
const ctx = useDb();
beforeAll(async () => {
  await seedProfile(ctx.db);
  await seedActivities(ctx.db, [run('street', '2030-03-01', { laps: hardLaps(45) })]);
  await seedPlan(ctx.db, [
    { id: 'p1', date: '2030-03-01', kind: 'quality', title: 'Umbral', main: [] },
    { id: 'p2', date: '2030-03-04', kind: 'quality', title: 'Series', main: [] },
  ]);
  await ctx.db.prepare("UPDATE plan_sessions SET activity_id = 'street' WHERE id = 'p1'").run();
});

it('a quality session on the treadmill moves neither the VDOT nor the predictions', async () => {
  const before = (await buildProgress(ctx.db, TODAY)).running;
  await seedActivities(ctx.db, [run('belt', '2030-03-04', { laps: hardLaps(33), surface: 'treadmill' })]);
  await ctx.db.prepare("UPDATE plan_sessions SET activity_id = 'belt' WHERE id = 'p2'").run();

  const after = (await buildProgress(ctx.db, TODAY)).running;
  expect(before.vdot).toBeCloseTo(45);
  expect(after.vdot).toBeCloseTo(45);
  expect(after.predictions).toEqual(before.predictions);
  expect((await buildToday(ctx.db, TODAY)).widgets.vdot).toBeCloseTo(45);
});
