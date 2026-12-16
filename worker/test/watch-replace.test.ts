import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { readProfile } from '../src/db/profile';
import type { PlanRow } from '../src/db/rows';
import type { ToolCaller } from '../src/sync/mcp-client';
import { replaceOnWatch } from '../src/sync/watch';
import { buildToday } from '../src/views/today';
import { freshDb } from './helpers/db';
import { seedPlan, seedProfile } from './helpers/seed';

const TODAY = '2030-03-06';

let ctx: Awaited<ReturnType<typeof freshDb>>;
beforeAll(async () => {
  ctx = await freshDb();
  await seedProfile(ctx.db);
  await seedPlan(ctx.db, [{ id: 'q', date: TODAY, kind: 'quality', title: 'Umbral', main: [{ kind: 'run', minutes: 8, hr: [165, 175] }] }]);
});
afterAll(async () => { await ctx.dispose(); });

function garmin(calls: string[], ids: number[], failDelete = false): ToolCaller {
  return async <T,>(name: string, args?: Record<string, unknown>) => {
    calls.push(name === 'delete_workout' ? `delete ${String(args?.workoutId)}` : name);
    if (name === 'delete_workout' && failDelete) throw new Error('not found');
    return (name === 'create_workout' ? { workoutId: ids.shift() } : {}) as T;
  };
}

const row = async () => (await ctx.db.prepare("SELECT * FROM plan_sessions WHERE id = 'q'").first<PlanRow>())!;

describe('replaceOnWatch', () => {
  it('the first send creates the workout and Today says it is on the watch', async () => {
    const calls: string[] = [];
    await replaceOnWatch(ctx.db, garmin(calls, [11]), await row(), await readProfile(ctx.db), 'treadmill');
    expect(calls).toEqual(['create_workout', 'schedule_workout']);
    expect((await buildToday(ctx.db, TODAY)).upcoming?.session.watch).toEqual({ surface: 'treadmill', current: true });
  });

  it('a session changed after sending is no longer current', async () => {
    await ctx.db.prepare(`UPDATE plan_sessions SET detail = '[{"kind":"run","minutes":10,"hr":[165,175]}]' WHERE id = 'q'`).run();
    expect((await buildToday(ctx.db, TODAY)).upcoming?.session.watch).toEqual({ surface: 'treadmill', current: false });
  });

  it('sending again deletes the previous workout before creating the new one', async () => {
    const calls: string[] = [];
    await replaceOnWatch(ctx.db, garmin(calls, [12]), await row(), await readProfile(ctx.db), 'street');
    expect(calls).toEqual(['delete 11', 'create_workout', 'schedule_workout']);
    expect((await buildToday(ctx.db, TODAY)).upcoming?.session.watch).toEqual({ surface: 'street', current: true });
  });

  it('a previous workout already gone from Garmin does not stop the new one', async () => {
    const calls: string[] = [];
    await replaceOnWatch(ctx.db, garmin(calls, [13], true), await row(), await readProfile(ctx.db), 'street');
    expect(calls).toEqual(['delete 12', 'create_workout', 'schedule_workout']);
    expect((await row()).watch_workout_id).toBe(13);
  });
});
