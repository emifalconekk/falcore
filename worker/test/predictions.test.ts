import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { buildProgress } from '../src/views/progress';
import { freshDb } from './helpers/db';
import { run, seedActivities, seedProfile } from './helpers/seed';

let ctx: Awaited<ReturnType<typeof freshDb>>;
beforeAll(async () => {
  ctx = await freshDb();
  await seedProfile(ctx.db);
  await seedActivities(ctx.db, [run('t1', '2030-02-01', { effective_vdot: 42 }), run('t2', '2030-03-01', { effective_vdot: 44 })]);
});
afterAll(async () => { await ctx.dispose(); });

describe('predictions over time', () => {
  it('gives the 5K, 10K, half and marathon times week by week, faster as the VDOT rises', async () => {
    const { predictionSeries } = (await buildProgress(ctx.db, '2030-03-06')).running;
    expect(predictionSeries.at(-1)!.times.map((t) => t.label)).toEqual(['5K', '10K', 'Media', 'Maratón']);
    const first = predictionSeries[0]!.times[0]!.seconds;
    const last = predictionSeries.at(-1)!.times[0]!.seconds;
    expect(last).toBeLessThan(first);
  });
});
