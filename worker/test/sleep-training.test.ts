import { addDays } from '@panel/core';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { buildSleepTraining } from '../src/views/sleep-training';
import { freshDb } from './helpers/db';
import { day, run, seedActivities, seedDays, seedPlan, seedProfile } from './helpers/seed';

const TODAY = '2030-03-31';
const FIRST = '2030-03-02';
let ctx: Awaited<ReturnType<typeof freshDb>>;

// 30 nights: even days sleep well (85) with high HRV; odd days badly (70) with low HRV.
const good = (i: number) => i % 2 === 0;

beforeAll(async () => {
  ctx = await freshDb();
  await seedProfile(ctx.db);
  await seedDays(ctx.db, Array.from({ length: 30 }, (_, i) => day(addDays(FIRST, i), {
    sleep_seconds: 7 * 3600, sleep_score: good(i) ? 85 : 70, hrv_last_night: good(i) ? 70 + (i % 3) : 58 + (i % 3),
  })));
  // Easy runs every day, same pace; heart rate about 1 bpm higher after a bad night, with a spread of several.
  const runs = Array.from({ length: 12 }, (_, i) => run(`e${i}`, addDays(FIRST, i), { distance_m: 6000, duration_s: 2160, avg_hr: good(i) ? 140 + (i % 3) * 4 : 141 + (i % 3) * 4, start_local: `${addDays(FIRST, i)}T07:30:00` }));
  await seedActivities(ctx.db, runs);
  await seedPlan(ctx.db, runs.map((r, i) => ({ id: `p${i}`, date: r.date!, kind: 'easy', title: 'Suave', main: [] })));
  await ctx.db.prepare("UPDATE plan_sessions SET status = 'done', activity_id = 'e' || substr(id, 2)").run();
});
afterAll(async () => { await ctx.dispose(); });

describe('sleep and training', () => {
  it('sleep and HRV: each night as a point, and a clear difference by how you slept', async () => {
    const { hrv } = await buildSleepTraining(ctx.db, TODAY);
    expect(hrv.points).toHaveLength(30);
    expect(hrv.points[0]).toEqual({ date: FIRST, score: 85, hrv: 70 });
    expect(hrv.byScore.verdict).toBe('clear');
    expect(hrv.byScore.groups.map((g) => g.n)).toEqual([15, 15]);
  });

  it('sleep after training: groups with fewer than 5 days are not compared', async () => {
    const { afterTraining } = await buildSleepTraining(ctx.db, TODAY);
    const byDay = Object.fromEntries(afterTraining.byDay.groups.map((g) => [g.label, g]));
    expect(byDay['Suave']).toMatchObject({ n: 12 });
    expect(byDay['Calidad']).toEqual({ label: 'Calidad', n: 0, mean: null });
    expect(afterTraining.byHour.groups.find((g) => g.label === 'Mañana')).toMatchObject({ n: 12 });
    expect(afterTraining.byHour.verdict).toBe('few');
  });

  it('sleep in your runs: a 1 bpm difference on easy runs is not clear', async () => {
    const { inRuns } = await buildSleepTraining(ctx.db, TODAY);
    expect(inRuns.easyHr.verdict).toBe('unclear');
    expect(inRuns.easyHr.groups.map((g) => g.n)).toEqual([6, 6]);
  });
});
