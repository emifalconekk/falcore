import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { buildParts } from '../src/coach/blocks';
import { runDetailFacts } from '../src/db/run-detail';
import { syncRunDetail } from '../src/sync/run-detail';
import type { ToolCaller } from '../src/sync/mcp-client';
import { freshDb } from './helpers/db';
import { run, seedActivities, seedProfile } from './helpers/seed';

const laps = [
  { intensityType: 'WARMUP', wktStepIndex: 0, duration: 600, distance: 1600, averageHR: 140, maxHR: 150 },
  { intensityType: 'ACTIVE', wktStepIndex: 1, duration: 300, distance: 1000, averageHR: 170, maxHR: 176 },
  { intensityType: 'ACTIVE', wktStepIndex: 1, duration: 300, distance: 1000, averageHR: 176, maxHR: 180 },
  { intensityType: 'RECOVERY', wktStepIndex: 2, duration: 120, distance: 200, averageHR: 150, maxHR: 170 },
  { intensityType: 'ACTIVE', wktStepIndex: 1, duration: 600, distance: 1950, averageHR: 178, maxHR: 185 },
];
// One row a second for 1620 s: 140 bpm warming up, then 175.
const details = { metrics: ['sumElapsedDuration', 'directHeartRate', 'directSpeed'], rows: Array.from({ length: 1620 }, (_, t) => [t, t < 600 ? 140 : 175, 3.3]) };

let ctx: Awaited<ReturnType<typeof freshDb>>;
const asked: string[] = [];
const call = (async (name: string, args: { activityId: number }) => {
  asked.push(`${name}:${args.activityId}`);
  if (name === 'get_activity_splits') return { activityId: args.activityId, lapDTOs: laps };
  return details;
}) as unknown as ToolCaller;

beforeAll(async () => {
  ctx = await freshDb();
  await seedProfile(ctx.db);
  await seedActivities(ctx.db, [
    run('101', '2030-03-05', { name: 'Umbral 3x10' }),
    run('102', '2030-03-06', { name: 'Cinta suave', surface: 'treadmill' }),
    { ...run('103', '2030-03-06'), sport: 'strength' },
  ]);
});
afterAll(async () => { await ctx.dispose(); });

describe('run detail', () => {
  it('the sync fetches laps and heart rate once per run, only for runs', async () => {
    expect(await syncRunDetail(ctx.db, call)).toBe(2);
    expect(asked.sort()).toEqual(['get_activity_details:101', 'get_activity_details:102', 'get_activity_splits:101', 'get_activity_splits:102']);
    expect(await syncRunDetail(ctx.db, call)).toBe(0);
  });

  it('the rep table joins auto-laps into reps, with pace and the steady heart rate after the ramp', async () => {
    const [part] = await buildParts(ctx.db, '[[block series 101]]', '2030-03-06');
    expect(part).toMatchObject({ kind: 'block', block: { type: 'series', title: 'Series · Umbral 3x10' } });
    const reps = (part as { block: { reps: unknown[] } }).block.reps;
    expect(reps).toEqual([
      { n: 1, seconds: 600, meters: 2000, paceSecKm: 300, avgHr: 173, steadyHr: 175, maxHr: 180 },
      { n: 2, seconds: 600, meters: 1950, paceSecKm: 308, avgHr: 178, steadyHr: 175, maxHr: 185 },
    ]);
  });

  it('the heart rate block: the line, the easy ceiling and the minutes above it', async () => {
    const [part] = await buildParts(ctx.db, '[[block hr 102]]', '2030-03-06');
    expect(part).toMatchObject({ kind: 'block', block: { type: 'hr', title: 'FC durante la corrida · Cinta suave', ceiling: 145 } });
    const block = (part as { block: { points: { t: number; hr: number }[]; minutesAbove: number } }).block;
    expect(block.points.length).toBeLessThanOrEqual(120);
    expect(block.minutesAbove).toBeCloseTo(17, 0);
  });

  it('a run without detail says so instead of a block', async () => {
    await seedActivities(ctx.db, [run('104', '2030-03-06')]);
    const [part] = await buildParts(ctx.db, '[[block series 104]]', '2030-03-06');
    expect(part).toMatchObject({ kind: 'missing' });
  });

  it('the facts the analysis template looks at', async () => {
    expect(await runDetailFacts(ctx.db, '102')).toEqual({ surface: 'treadmill', minutesAboveCeiling: expect.closeTo(17, 0) });
    expect(await runDetailFacts(ctx.db, '104')).toBeUndefined();
  });
});

it('a run with more than 40 laps asks for all of them', async () => {
  const many = Array.from({ length: 45 }, () => laps[1]!);
  const trimming = (async (name: string, args: { detailed?: boolean }) =>
    name === 'get_activity_splits' ? { lapDTOs: args.detailed ? many : '[45 items omitted, call again with detailed=true]' } : details) as unknown as ToolCaller;
  await seedActivities(ctx.db, [run('105', '2030-03-07')]);
  await syncRunDetail(ctx.db, trimming);
  expect(JSON.parse((await ctx.db.prepare("SELECT laps FROM activities WHERE id = '105'").first<string>('laps'))!)).toHaveLength(45);
});

it('a run Garmin cannot return does not hold back the others, and the failure still shows', async () => {
  await seedActivities(ctx.db, [run('201', '2030-03-10'), run('200', '2030-03-09')]);
  const broken = (async (name: string, args: { activityId: number }) => {
    if (name === 'get_activity_splits' && args.activityId === 201) throw new Error('Garmin: HTTP 500');
    return name === 'get_activity_splits' ? { lapDTOs: laps } : details;
  }) as unknown as ToolCaller;
  await expect(syncRunDetail(ctx.db, broken)).rejects.toThrow('Garmin: HTTP 500');
  const lapsOf = (id: string) => ctx.db.prepare('SELECT laps FROM activities WHERE id = ?').bind(id).first<string | null>('laps');
  expect(await lapsOf('200')).not.toBeNull();
  expect(await lapsOf('201')).toBeNull();
});
