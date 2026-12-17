import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { buildToday } from '../src/views/today';
import { buildCalendar } from '../src/views/calendar';
import { freshDb } from './helpers/db';
import { run, seedActivities, seedPlan, seedProfile } from './helpers/seed';

const TODAY = '2030-03-06';

let ctx: Awaited<ReturnType<typeof freshDb>>;
beforeAll(async () => {
  ctx = await freshDb();
  await seedProfile(ctx.db);
  await seedPlan(ctx.db, [{ id: 'q', date: TODAY, kind: 'quality', title: 'Umbral', main: [{ kind: 'repeat', times: 3, steps: [{ kind: 'run', minutes: 8, pace: ['4:45', '4:55'] }, { kind: 'recover', minutes: 2 }] }] }]);
  await seedActivities(ctx.db, [run('t1', TODAY, { surface: 'treadmill' })]);
  await ctx.db.prepare("UPDATE plan_sessions SET status = 'done', activity_id = 't1' WHERE id = 'q'").run();
});
afterAll(async () => { await ctx.dispose(); });

describe('the pace of a treadmill run', () => {
  it('comes from the plan\'s speed when the athlete gave none, never from the watch', async () => {
    const view = await buildToday(ctx.db, TODAY);
    expect(view.upcoming?.finished?.paceSecPerKm).toBe(290);
    expect(view.lastRun?.paceSecPerKm).toBe(290);
    const [day] = await buildCalendar(ctx.db, TODAY, TODAY, TODAY);
    expect(day!.done.runs[0]!.paceSecPerKm).toBe(290);
  });

  it('comes from the speed the athlete said once it is kept', async () => {
    await ctx.db.prepare('UPDATE activities SET treadmill_kmh = 12.6 WHERE id = ?').bind('t1').run();
    const view = await buildToday(ctx.db, TODAY);
    expect(view.upcoming?.finished?.paceSecPerKm).toBe(286);
    const [day] = await buildCalendar(ctx.db, TODAY, TODAY, TODAY);
    expect(day!.done.runs[0]!.paceSecPerKm).toBe(286);
  });
});
