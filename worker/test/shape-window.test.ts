import { addDays } from '@panel/core';
import { afterAll, beforeAll, expect, it } from 'vitest';
import { buildProgress } from '../src/views/progress';
import { buildSeries } from '../src/views/series';
import { buildToday } from '../src/views/today';
import { freshDb } from './helpers/db';
import { run, seedActivities, seedPlan, seedProfile } from './helpers/seed';

const TODAY = '2030-06-20';
let ctx: Awaited<ReturnType<typeof freshDb>>;
beforeAll(async () => {
  ctx = await freshDb();
  await seedProfile(ctx.db);
  await seedActivities(ctx.db, [
    run('old', addDays(TODAY, -80), { effective_vdot: 50, training_load: 200 }),
    run('new', addDays(TODAY, -5), { effective_vdot: 42, training_load: 60 }),
  ]);
  await seedPlan(ctx.db, [{ id: 'q', date: addDays(TODAY, -80), kind: 'quality', title: 'Series', main: [] }]);
  await ctx.db.prepare("UPDATE plan_sessions SET status = 'done', activity_id = 'old' WHERE id = 'q'").run();
});
afterAll(async () => { await ctx.dispose(); });

it('Today and Progress show the same VDOT and the same load ratio', async () => {
  const [today, progress] = await Promise.all([buildToday(ctx.db, TODAY), buildProgress(ctx.db, TODAY)]);
  expect(today.widgets.vdot).toBeCloseTo(progress.running.vdot!);
  expect(today.widgets.loadRatio).toBeCloseTo(progress.running.load.at(-1)!.ratio!);
});

it('a race moves the VDOT of the chat trend as it moves the one in Progress', async () => {
  await ctx.db.prepare("INSERT INTO goals (kind, distance_m, target_s, date, surface, created_at) VALUES ('race', 10000, 2700, ?, 'street', '2030-01-01')").bind(addDays(TODAY, -5)).run();
  const [trend, progress] = await Promise.all([buildSeries(ctx.db, 'vdot', 'week', TODAY), buildProgress(ctx.db, TODAY)]);
  expect(progress.running.vdot).toBeCloseTo(42);
  expect(trend.points.at(-1)!.value).toBeCloseTo(progress.running.vdot!);
});
