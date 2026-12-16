import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { runTool } from '../src/coach/tools';
import { freshDb } from './helpers/db';
import { run, seedActivities } from './helpers/seed';

let ctx: Awaited<ReturnType<typeof freshDb>>;
beforeAll(async () => {
  ctx = await freshDb();
  const laps = JSON.stringify([{ intensityType: 'ACTIVE', duration: 300, distance: 1000, averageHR: 170, maxHR: 175 }]);
  const samples = JSON.stringify(Array.from({ length: 500 }, (_, i) => ({ t: i * 5, hr: 150, speed: 3 })));
  await seedActivities(ctx.db, [run('r1', '2030-03-05', { laps, hr_samples: samples, analyzed_at: '2030-03-05T22:00:00Z' })]);
});
afterAll(async () => { await ctx.dispose(); });

describe('get_activities for the coach', () => {
  it('leaves out the second-by-second detail, which reaches the coach through the cards', async () => {
    const { content } = await runTool(ctx.db, 'get_activities', { from: '2030-03-01', to: '2030-03-06' });
    const [activity] = JSON.parse(content) as Record<string, unknown>[];
    expect(activity).toMatchObject({ id: 'r1', distance_m: 6000, avg_hr: 140, effective_vdot: 42 });
    expect(activity).not.toHaveProperty('laps');
    expect(activity).not.toHaveProperty('hr_samples');
    expect(activity).not.toHaveProperty('analyzed_at');
  });
});
