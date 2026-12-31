import { beforeAll, describe, expect, it } from 'vitest';
import { buildProgress } from '../src/views/progress';
import { useDb } from './helpers/db';
import { run, seedActivities, seedProfile } from './helpers/seed';

const ctx = useDb();
const easy = { distance_m: 5600, duration_s: 2400, avg_hr: 140, max_hr: 155 };
beforeAll(async () => {
  await seedProfile(ctx.db);
  await seedActivities(ctx.db, [
    run('old', '2028-12-01', easy),
    run('first', '2029-06-01', easy),
    run('reps', '2030-02-01', { ...easy, max_hr: 185 }),
    run('belt', '2030-02-10', { ...easy, surface: 'treadmill' }),
    run('last', '2030-03-01', { ...easy, distance_m: 6160 }),
  ]);
});

describe('the efficiency factor in Progress', () => {
  it('has one point per easy street run of the last year, oldest first', async () => {
    const { efficiency } = (await buildProgress(ctx.db, '2030-03-06')).running;
    expect(efficiency.map((p) => p.date)).toEqual(['2029-06-01', '2030-03-01']);
    expect(efficiency[0]!.ef).toBeCloseTo(1);
    expect(efficiency[1]!.ef).toBeCloseTo(1.1);
  });
});
