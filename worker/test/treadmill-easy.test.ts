import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { readProfile } from '../src/db/profile';
import type { PlanRow } from '../src/db/rows';
import type { ToolCaller } from '../src/sync/mcp-client';
import { replaceOnWatch } from '../src/sync/watch';
import { buildToday } from '../src/views/today';
import { freshDb } from './helpers/db';
import { run, seedActivities, seedPlan, seedProfile } from './helpers/seed';

const TODAY = '2030-03-06';

let ctx: Awaited<ReturnType<typeof freshDb>>;
beforeAll(async () => {
  ctx = await freshDb();
  await seedProfile(ctx.db);
  await seedPlan(ctx.db, [{ id: 'e', date: TODAY, kind: 'easy', title: 'Suave', main: [{ kind: 'run', minutes: 35, hr: [125, 145] }] }]);
  await seedActivities(ctx.db, [run('r1', '2030-03-01'), run('r2', '2030-03-03')]);
});
afterAll(async () => { await ctx.dispose(); });

describe('easy runs on the treadmill', () => {
  it('Today shows the easy speed in km/h on the treadmill step', async () => {
    const { upcoming } = await buildToday(ctx.db, TODAY);
    expect(upcoming?.session.treadmill[1]).toMatchObject({ note: expect.stringMatching(/^\d+,\d–\d+,\d km\/h, ajustá por FC$/) });
  });

  it('the watch gets the same speed in the step note', async () => {
    let steps: { note?: string }[] = [];
    const garmin: ToolCaller = async <T,>(name: string, args?: Record<string, unknown>) => {
      if (name === 'create_workout') steps = args!.steps as { note?: string }[];
      return (name === 'create_workout' ? { workoutId: 5 } : {}) as T;
    };
    const row = (await ctx.db.prepare("SELECT * FROM plan_sessions WHERE id = 'e'").first<PlanRow>())!;
    await replaceOnWatch(ctx.db, garmin, row, await readProfile(ctx.db), 'treadmill');
    expect(steps[1]?.note).toMatch(/km\/h, ajustá por FC/);
  });
});
