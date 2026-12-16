import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { buildToday } from '../src/views/today';
import { freshDb } from './helpers/db';
import { run, seedActivities, seedPlan, seedProfile } from './helpers/seed';

const TODAY = '2030-03-06';

let ctx: Awaited<ReturnType<typeof freshDb>>;
beforeAll(async () => {
  ctx = await freshDb();
  await seedProfile(ctx.db);
  await seedPlan(ctx.db, [
    { id: 'q', date: TODAY, kind: 'quality', title: 'Umbral', main: [] },
    { id: 'e', date: '2030-03-07', kind: 'easy', title: 'Suave', main: [] },
  ]);
  await seedActivities(ctx.db, [run('r1', TODAY, { surface: 'treadmill' })]);
  await ctx.db.prepare("UPDATE plan_sessions SET status = 'done', activity_id = 'r1' WHERE id = 'q'").run();
});
afterAll(async () => { await ctx.dispose(); });

describe('Today once its run is done', () => {
  it('brings the run\'s numbers for the card', async () => {
    const { upcoming } = await buildToday(ctx.db, TODAY);
    expect(upcoming?.finished).toMatchObject({ km: 6, durationSec: 2400, paceSecPerKm: null, avgHr: 140 });
  });

  it('keeps today\'s run, waiting for Analizar', async () => {
    const { upcoming } = await buildToday(ctx.db, TODAY);
    expect(upcoming).toMatchObject({ day: 'today', session: { id: 'q', status: 'done', activityId: 'r1' }, finished: { analyzed: false, verdict: null } });
  });

  it('says it was analyzed once Analizar ran', async () => {
    await ctx.db.prepare("UPDATE activities SET analyzed_at = '2030-03-06T21:00:00Z' WHERE id = 'r1'").run();
    expect((await buildToday(ctx.db, TODAY)).upcoming?.finished).toMatchObject({ analyzed: true });
  });

  it('looks ahead to tomorrow the next day', async () => {
    expect((await buildToday(ctx.db, '2030-03-07')).upcoming).toMatchObject({ day: 'today', session: { id: 'e' } });
  });
});
