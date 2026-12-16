import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { writeSetting } from '../src/db/profile';
import { buildToday } from '../src/views/today';
import { freshDb } from './helpers/db';
import { seedPlan, seedProfile } from './helpers/seed';

const TODAY = '2030-03-06';
const TOMORROW = '2030-03-07';
const hour = (date: string, time: string, tempC: number) => ({ time: `${date}T${time}`, tempC, dewC: 10, precipProb: 0 });

let ctx: Awaited<ReturnType<typeof freshDb>>;
beforeAll(async () => {
  ctx = await freshDb();
  await seedProfile(ctx.db);
  await seedPlan(ctx.db, [{ id: 'q', date: TODAY, kind: 'quality', title: 'Series', main: [] }]);
  // The coolest hour of today is 7:00; tonight is warmer; tomorrow's best is 6:00.
  await writeSetting(ctx.db, 'forecast', [
    hour(TODAY, '07:00', 14), hour(TODAY, '20:00', 22), hour(TODAY, '23:00', 20),
    hour(TOMORROW, '06:00', 13), hour(TOMORROW, '20:00', 21),
  ]);
});
afterAll(async () => { await ctx.dispose(); });

describe('best hour to run today', () => {
  it('at 10:00 it picks among the hours still ahead, not 7:00', async () => {
    const { bestHour } = await buildToday(ctx.db, TODAY, '10:00');
    expect(bestHour!.time >= '10:00').toBe(true);
    expect(bestHour).toMatchObject({ time: '23:00' });
    expect(bestHour).not.toHaveProperty('tomorrow');
  });

  it('at 22:00, with no good hour left today, it gives tomorrow\'s best', async () => {
    expect((await buildToday(ctx.db, TODAY, '22:00')).bestHour).toEqual({ time: '06:00', tempC: 13, dewC: 10, tomorrow: true });
  });
});
