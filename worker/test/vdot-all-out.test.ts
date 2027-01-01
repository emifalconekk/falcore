import { beforeAll, expect, it } from 'vitest';
import { vdotFromRace } from '@panel/core';
import { buildProgress } from '../src/views/progress';
import { useDb } from './helpers/db';
import { run, seedActivities, seedGoal, seedPlan, seedProfile } from './helpers/seed';

const ctx = useDb();
const TEST_LAPS = JSON.stringify([
  { intensityType: 'WARMUP', wktStepIndex: 0, distance: 2000, duration: 720 },
  { intensityType: 'INTERVAL', wktStepIndex: 1, distance: 5000, duration: 1200 },
]);
const vdotOn = async (date: string) => (await buildProgress(ctx.db, date)).running.vdot;

beforeAll(async () => {
  await seedProfile(ctx.db);
  await seedActivities(ctx.db, [
    run('test', '2030-03-01', { effective_vdot: 41, distance_m: 7000, duration_s: 1920, laps: TEST_LAPS }),
    run('later', '2030-03-04', { effective_vdot: 44, laps: TEST_LAPS }),
    // A race run without a heart rate strap: no estimate, but a real time.
    run('race', '2030-03-20', { effective_vdot: null, avg_hr: null, distance_m: 10000, duration_s: 2400, laps: JSON.stringify([{ intensityType: 'INTERVAL', distance: 10000, duration: 2400 }]) }),
  ]);
  await seedGoal(ctx.db, { kind: 'race', distance_m: 10000, target_s: 2400, date: '2030-03-20', surface: 'street' });
  await seedPlan(ctx.db, [
    { id: 'p1', date: '2030-03-01', kind: 'test', title: 'Test 5K', main: [] },
    { id: 'p2', date: '2030-03-04', kind: 'quality', title: 'Umbral', main: [] },
  ]);
  await ctx.db.batch([
    ctx.db.prepare("UPDATE plan_sessions SET activity_id = 'test' WHERE id = 'p1'"),
    ctx.db.prepare("UPDATE plan_sessions SET activity_id = 'later' WHERE id = 'p2'"),
  ]);
});

it('a 5K test sets the VDOT with its real time, and a later quality session does not move it', async () => {
  expect(await vdotOn('2030-03-02')).toBeCloseTo(vdotFromRace(5000, 1200), 5);
  expect(await vdotOn('2030-03-06')).toBeCloseTo(vdotFromRace(5000, 1200), 5);
});

it('a race sets it from that day on', async () => {
  expect(await vdotOn('2030-03-21')).toBeCloseTo(vdotFromRace(10000, 2400), 5);
});

it('a warm-up recorded apart never stands for the race, even while the race has no laps yet', async () => {
  const jog = JSON.stringify([{ intensityType: 'INTERVAL', distance: 2000, duration: 780 }]);
  await seedActivities(ctx.db, [run('jog', '2030-03-20', { effective_vdot: 30, distance_m: 2000, duration_s: 780, laps: jog })]);
  expect(await vdotOn('2030-03-21')).toBeCloseTo(vdotFromRace(10000, 2400), 5);

  await ctx.db.prepare("UPDATE activities SET laps = NULL WHERE id = 'race'").run();
  expect(await vdotOn('2030-03-21')).toBeCloseTo(vdotFromRace(5000, 1200), 5);
});
