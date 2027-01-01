import { beforeAll, describe, expect, it } from 'vitest';
import { buildProgress } from '../src/views/progress';
import { useDb } from './helpers/db';
import { hardLaps, run, seedActivities, seedProfile } from './helpers/seed';

const ctx = useDb();
beforeAll(async () => {
  await seedProfile(ctx.db);
  await seedActivities(ctx.db, [run('t1', '2030-02-01', { laps: hardLaps(42) }), run('t2', '2030-03-01', { laps: hardLaps(44) })]);
});

describe('predictions over time', () => {
  it('gives the 5K, 10K, half and marathon times week by week, faster as the VDOT rises', async () => {
    const { predictionSeries } = (await buildProgress(ctx.db, '2030-03-06')).running;
    expect(predictionSeries.at(-1)!.times.map((t) => t.label)).toEqual(['5K', '10K', 'Media', 'Maratón']);
    const first = predictionSeries[0]!.times[0]!.seconds;
    const last = predictionSeries.at(-1)!.times[0]!.seconds;
    expect(last).toBeLessThan(first);
  });
});
