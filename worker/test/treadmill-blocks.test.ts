import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { cardForCoach } from '../src/coach/blocks';
import { runTool } from '../src/coach/tools';
import { freshDb } from './helpers/db';
import { run, seedActivities, seedPlan, seedProfile } from './helpers/seed';

const TODAY = '2030-03-06';
const laps = JSON.stringify([
  { intensityType: 'WARMUP', wktStepIndex: 0, duration: 300, distance: 500, averageHR: 110, maxHR: 120 },
  { intensityType: 'ACTIVE', wktStepIndex: 1, duration: 480, distance: 1500, averageHR: 168, maxHR: 176 },
]);
const samples = JSON.stringify(Array.from({ length: 160 }, (_, i) => ({ t: i * 5, hr: 140 + (i % 20), speed: 3 })));

let ctx: Awaited<ReturnType<typeof freshDb>>;
beforeAll(async () => {
  ctx = await freshDb();
  await seedProfile(ctx.db);
  await seedActivities(ctx.db, [
    run('t1', TODAY, { surface: 'treadmill', name: 'Cinta umbral', laps, hr_samples: samples }),
    run('t2', '2030-03-01', { surface: 'treadmill', name: 'Cinta umbral' }),
    run('s1', '2030-03-03', { name: 'Calle', laps, hr_samples: samples }),
  ]);
  await seedPlan(ctx.db, [{ id: 'q', date: TODAY, kind: 'quality', title: 'Umbral', main: [{ kind: 'repeat', times: 3, steps: [{ kind: 'run', minutes: 8, pace: ['4:45', '4:55'] }, { kind: 'recover', minutes: 2 }] }] }]);
  await ctx.db.prepare("UPDATE plan_sessions SET status = 'done', activity_id = 't1' WHERE id = 'q'").run();
});
afterAll(async () => { await ctx.dispose(); });

const block = async (card: string) => (await cardForCoach(ctx.db, card, TODAY)).part;

describe('treadmill speed in the analysis blocks', () => {
  it('without the athlete\'s speed, the rep table goes with the plan\'s speed and no watch pace', async () => {
    expect(await block('series t1')).toMatchObject({ kind: 'block', block: { treadmill: { kmh: [12.2, 12.6], from: 'plan' }, reps: [{ paceSecKm: null }] } });
  });

  it('the coach keeps the speed the athlete gave, and the table uses it', async () => {
    expect(await runTool(ctx.db, 'set_treadmill_speed', { activity: 't1', kmh: 12.6 })).toMatchObject({ isError: false });
    expect(await block('series t1')).toMatchObject({ block: { treadmill: { kmh: [12.6, 12.6], from: 'athlete' } } });
  });

  it('only a treadmill run takes a speed, and only a sensible one', async () => {
    expect(await runTool(ctx.db, 'set_treadmill_speed', { activity: 's1', kmh: 12 })).toMatchObject({ isError: true });
    expect(await runTool(ctx.db, 'set_treadmill_speed', { activity: 't1', kmh: 126 })).toMatchObject({ isError: true });
  });

  it('a street run keeps the watch pace', async () => {
    expect(await block('series s1')).toMatchObject({ block: { reps: [{ paceSecKm: 320 }] } });
    expect((await block('series s1')) as { block: object }).not.toHaveProperty('block.treadmill');
  });

  it('treadmill runs show no pace among similar runs nor at a fixed HR', async () => {
    const similar = await block('similar t1') as { block: { runs: { paceSec: number | null }[] } };
    expect(similar.block.runs.filter((r) => r.paceSec !== null)).toHaveLength(1);
    expect(await block('hr t1')).toMatchObject({ block: { paceAtHr: null } });
  });
});
