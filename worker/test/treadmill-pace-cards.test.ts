import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { buildToday } from '../src/views/today';
import { freshDb } from './helpers/db';
import { run, seedActivities, seedPlan, seedProfile } from './helpers/seed';

const TODAY = '2030-03-06';

let ctx: Awaited<ReturnType<typeof freshDb>>;
beforeAll(async () => {
  ctx = await freshDb();
  await seedProfile(ctx.db);
  await seedPlan(ctx.db, [{ id: 'q', date: TODAY, kind: 'quality', title: 'Umbral', main: [] }]);
  await seedActivities(ctx.db, [run('t1', TODAY, { surface: 'treadmill' })]);
  await ctx.db.prepare("UPDATE plan_sessions SET status = 'done', activity_id = 't1' WHERE id = 'q'").run();
});
afterAll(async () => { await ctx.dispose(); });

describe('a treadmill run on Today', () => {
  it('comes without the watch\'s pace, on both run cards', async () => {
    const view = await buildToday(ctx.db, TODAY);
    expect(view.upcoming?.finished).toMatchObject({ km: 6, avgHr: 140, paceSecPerKm: null });
    expect(view.lastRun).toMatchObject({ id: 't1', paceSecPerKm: null });
  });
});
