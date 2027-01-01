import { beforeAll, describe, expect, it } from 'vitest';
import { vdotFromRace } from '@panel/core';
import app from '../src/index';
import { createSession } from '../src/auth';
import { runTool } from '../src/coach/tools';
import { activitiesBetween, allGoals } from '../src/db/queries';
import { readProfile } from '../src/db/profile';
import { buildProgress } from '../src/views/progress';
import { raceDays, runVdots } from '../src/views/shared';
import { useDb } from './helpers/db';
import { hardLaps, run, seedActivities, seedGoal, seedPlan, seedProfile } from './helpers/seed';

const ctx = useDb();
const km = (duration: number) => ({ intensityType: 'INTERVAL', distance: 1000, duration, averageHR: 175 });
// It starts too fast: its best 3 km say more than the whole 5K.
const FADING = JSON.stringify([270, 270, 270, 300, 320].map(km));
const WHOLE = vdotFromRace(5000, 1430);

beforeAll(async () => {
  await seedProfile(ctx.db);
  await seedActivities(ctx.db, [run('test', '2030-01-02', { laps: FADING }), run('race', '2030-02-02', { laps: FADING }), run('easy', '2030-02-04', { laps: JSON.stringify([{ ...km(400), averageHR: 130 }]) })]);
  await seedPlan(ctx.db, [{ id: 'p1', date: '2030-01-02', kind: 'test', title: 'Test 5K', main: [] }]);
  await ctx.db.prepare("UPDATE plan_sessions SET activity_id = 'test' WHERE id = 'p1'").run();
  await seedGoal(ctx.db, { kind: 'race', distance_m: 5000, target_s: 1400, date: '2030-02-02', surface: 'street' });
});

describe('the VDOT of one run is the same everywhere', () => {
  it('a test and a race count whole, an easy run has none', async () => {
    const vdots = runVdots(await activitiesBetween(ctx.db, '2030-01-01', '2030-02-28'), await readProfile(ctx.db), raceDays(await allGoals(ctx.db)));
    expect(vdots.get('test')).toBeCloseTo(WHOLE, 5);
    expect(vdots.get('race')).toBeCloseTo(WHOLE, 5);
    expect(vdots.has('easy')).toBe(false);
  });

  it('the activity sheet shows the same one', async () => {
    const env = { DB: ctx.db, APP_VERSION: 'dev', TIMEZONE: 'America/Montevideo' };
    const headers = { Cookie: `panel_session=${await createSession(ctx.db)}` };
    for (const id of ['test', 'race']) {
      const detail = (await (await app.request(`/api/activities/${id}`, { headers }, env)).json()) as { vdot: number };
      expect(detail.vdot).toBeCloseTo(WHOLE, 5);
    }
  });

  it('the coach reads the same one, rounded', async () => {
    const { content } = await runTool(ctx.db, 'get_activities', { from: '2030-01-01', to: '2030-02-28' });
    const runs = JSON.parse(content as string) as { id: string; vdot?: number }[];
    expect(runs.find((r) => r.id === 'race')!.vdot).toBeCloseTo(WHOLE, 1);
  });
});

it('the last point of the series is today, not the coming Sunday', async () => {
  // On Sunday 2030-04-28 the race is out of its 12 weeks; on Saturday it is still the base.
  await seedActivities(ctx.db, [run('later', '2030-04-10', { laps: hardLaps(30) })]);
  const { running } = await buildProgress(ctx.db, '2030-04-27');
  expect(running.vdotSeries.at(-1)!.vdot).toBeCloseTo(running.vdot!, 5);
});
