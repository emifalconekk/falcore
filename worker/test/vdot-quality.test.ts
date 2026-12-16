import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { buildProgress } from '../src/views/progress';
import { buildToday } from '../src/views/today';
import { freshDb } from './helpers/db';
import { run, seedActivities, seedPlan, seedProfile } from './helpers/seed';

let ctx: Awaited<ReturnType<typeof freshDb>>;
beforeAll(async () => {
  ctx = await freshDb();
  await seedProfile(ctx.db);
  await seedActivities(ctx.db, [
    run('q1', '2030-03-02', { effective_vdot: 45 }),
    run('e1', '2030-03-04', { effective_vdot: 38 }),
    run('q0', '2030-01-05', { effective_vdot: 41 }),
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
afterAll(async () => { await ctx.dispose(); });

describe('current VDOT from quality sessions', () => {
  it('an easy run after a threshold session does not move it', async () => {
    const { widgets } = await buildToday(ctx.db, '2030-03-05');
    expect(widgets.vdot).toBeCloseTo(45, 5);
    const { running } = await buildProgress(ctx.db, '2030-03-05');
    expect(running.vdot).toBeCloseTo(45, 5);
    expect(running.vdotStale).toBe(false);
  });

  it('with only easy runs in 6 weeks, uses the last quality session and marks it old', async () => {
    const { running } = await buildProgress(ctx.db, '2030-04-20');
    expect(running.vdot).toBeCloseTo(45, 5);
    expect(running.vdotStale).toBe(true);
    expect(running.vdotFrom).toBe('2030-03-02');
  });
});
