import { beforeAll, describe, expect, it } from 'vitest';
import { buildProgress } from '../src/views/progress';
import { buildToday } from '../src/views/today';
import { useDb } from './helpers/db';
import { hardLaps, run, seedActivities, seedPlan, seedProfile } from './helpers/seed';

const ctx = useDb();
beforeAll(async () => {
  await seedProfile(ctx.db);
  await seedActivities(ctx.db, [
    run('q1', '2030-03-02', { laps: hardLaps(45) }),
    run('e1', '2030-03-04', { laps: JSON.stringify([{ intensityType: 'ACTIVE', wktStepIndex: 0, distance: 6000, duration: 2400, averageHR: 140 }]) }),
    run('q0', '2030-01-05', { laps: hardLaps(41) }),
  ]);
  await seedPlan(ctx.db, [
    { id: 'p1', date: '2030-03-02', kind: 'quality', title: 'Umbral', main: [] },
    { id: 'p2', date: '2030-03-04', kind: 'easy', title: 'Suave', main: [] },
    { id: 'p0', date: '2030-01-05', kind: 'test', title: 'Test', main: [] },
  ]);
  await ctx.db.batch([
    ctx.db.prepare("UPDATE plan_sessions SET activity_id = 'q1' WHERE id = 'p1'"),
    ctx.db.prepare("UPDATE plan_sessions SET activity_id = 'e1' WHERE id = 'p2'"),
    ctx.db.prepare("UPDATE plan_sessions SET activity_id = 'q0' WHERE id = 'p0'"),
  ]);
});

describe('current VDOT from the hard runs', () => {
  it('an easy run after a threshold session does not move it', async () => {
    const { widgets } = await buildToday(ctx.db, '2030-03-05');
    expect(widgets.vdot).toBeCloseTo(45, 5);
    const { running } = await buildProgress(ctx.db, '2030-03-05');
    expect(running.vdot).toBeCloseTo(45, 5);
    expect(running.vdotStale).toBe(false);
  });

  it('with only easy runs in 6 weeks, uses the last hard run and marks it old', async () => {
    const { running } = await buildProgress(ctx.db, '2030-04-20');
    expect(running.vdot).toBeCloseTo(45, 5);
    expect(running.vdotStale).toBe(true);
    expect(running.vdotFrom).toBe('2030-03-02');
  });
});
