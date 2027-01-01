import { beforeAll, describe, expect, it } from 'vitest';
import { goalBar, raceTimeForVdot } from '@panel/core';
import { buildProgress } from '../src/views/progress';
import { useDb } from './helpers/db';
import { hardLaps, run, seedActivities, seedGoal, seedProfile } from './helpers/seed';

const ctx = useDb();
beforeAll(async () => {
  await seedProfile(ctx.db);
  // The goal is set on 2030-01-01 (seedGoal): the mark then comes from the runs before it.
  await seedActivities(ctx.db, [run('a', '2029-12-20', { laps: hardLaps(40) }), run('b', '2030-03-01', { laps: hardLaps(44) })]);
  await seedGoal(ctx.db, { kind: 'race', distance_m: 5000, target_s: 1200, date: '2030-03-20' });
});

describe('race goal bar', () => {
  it('starts at the mark when the goal was set and fills toward the target', async () => {
    const [goal] = (await buildProgress(ctx.db, '2030-03-06')).races;
    expect(goal!.startSec).toBeCloseTo(raceTimeForVdot(5000, 40));
    expect(goal!.bar).toBeCloseTo(goalBar(raceTimeForVdot(5000, 40), raceTimeForVdot(5000, 44), 1200), 5);
    expect(goal!.pace).toBe('red');
  });
});
