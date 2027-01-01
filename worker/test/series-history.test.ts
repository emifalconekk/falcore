import { beforeAll, describe, expect, it } from 'vitest';
import { buildSeries } from '../src/views/series';
import { useDb } from './helpers/db';
import { day, hardLaps, run, seedActivities, seedDays, seedProfile } from './helpers/seed';

const ctx = useDb();
const TODAY = '2030-03-06';

beforeAll(async () => {
  await seedProfile(ctx.db);
  await seedActivities(ctx.db, [run('first', '2029-10-10', { distance_m: 9000, laps: hardLaps(41) }), run('last', '2030-03-05', { distance_m: 6000, laps: hardLaps(43) })]);
  await seedDays(ctx.db, [day('2030-02-12', { steps: 7000, hrv_last_night: null }), day('2030-02-26', { steps: 9000, hrv_last_night: 52 })]);
});

describe('the whole history starts at the first reading of its own metric', () => {
  it('km and VDOT go back to the first run, before the first synced day', async () => {
    const km = await buildSeries(ctx.db, 'km', 'all', TODAY);
    expect(km.points[0]).toMatchObject({ date: '2029-10-08', value: 9 });
    expect(km.points.at(-1)).toMatchObject({ date: '2030-03-04', value: 6 });
    const vdot = await buildSeries(ctx.db, 'vdot', 'all', TODAY);
    expect(vdot.points[0]).toMatchObject({ date: '2029-10-08', value: expect.closeTo(41) });
  });

  it('a daily metric skips the days before its first reading', async () => {
    expect((await buildSeries(ctx.db, 'steps', 'all', TODAY)).points[0]).toMatchObject({ date: '2030-02-11', value: 7000 });
    expect((await buildSeries(ctx.db, 'hrv', 'all', TODAY)).points[0]).toMatchObject({ date: '2030-02-25', value: 52 });
  });

  it('a metric with no readings has only this week', async () => {
    expect((await buildSeries(ctx.db, 'weight', 'all', TODAY)).points).toEqual([{ date: '2030-03-04', value: null, low: null, high: null }]);
  });
});
