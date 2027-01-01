import { beforeEach, describe, expect, it } from 'vitest';
import { syncOlderDays } from '../src/sync/garmin';
import type { ToolCaller } from '../src/sync/mcp-client';
import { useDb } from './helpers/db';
import { day, run, seedActivities, seedDays } from './helpers/seed';

const ctx = useDb();
const dates = async () => (await ctx.db.prepare('SELECT date FROM days ORDER BY date').all<{ date: string }>()).results.map((d) => d.date);

/** A Garmin that writes down the days it was asked for; `broken` is a day whose HRV fails. */
function garmin(broken?: string) {
  const asked = new Set<string>();
  const call: ToolCaller = async <T,>(name: string, args?: Record<string, unknown>) => {
    const date = String(args?.date);
    asked.add(date);
    if (name === 'get_hrv_data' && date === broken) throw new Error('Garmin down');
    if (name === 'get_daily_summary') return { totalSteps: 5000 } as T;
    return (name === 'get_sleep_data' ? { dailySleepDTO: {}, sleepLevels: [] } : {}) as T;
  };
  return { call, asked };
}

beforeEach(async () => {
  await ctx.db.batch([ctx.db.prepare('DELETE FROM days'), ctx.db.prepare('DELETE FROM activities')]);
  await seedDays(ctx.db, [day('2030-03-10', { steps: 8000 })]);
  await seedActivities(ctx.db, [run('first', '2030-03-05')]);
});

describe('the days before the first sync', () => {
  it('come a few at a time, going back, until the first stored activity', async () => {
    expect(await syncOlderDays(ctx.db, garmin().call, 3)).toBe(3);
    expect(await dates()).toEqual(['2030-03-07', '2030-03-08', '2030-03-09', '2030-03-10']);
    expect(await syncOlderDays(ctx.db, garmin().call, 3)).toBe(2);
    expect((await dates())[0]).toBe('2030-03-05');
    const done = garmin();
    expect(await syncOlderDays(ctx.db, done.call, 3)).toBe(0);
    expect(done.asked.size).toBe(0);
    expect(await ctx.db.prepare("SELECT steps FROM days WHERE date = '2030-03-10'").first('steps')).toBe(8000);
  });

  it('a failure stores nothing, says so, and the same days are asked again', async () => {
    await expect(syncOlderDays(ctx.db, garmin('2030-03-08').call, 3)).rejects.toThrow('Garmin down');
    expect(await dates()).toEqual(['2030-03-10']);
    const again = garmin();
    await syncOlderDays(ctx.db, again.call, 3);
    expect([...again.asked].sort()).toEqual(['2030-03-07', '2030-03-08', '2030-03-09']);
  });

  it('a night whose stages could not be read is asked again too', async () => {
    const call: ToolCaller = async <T,>(name: string, args?: Record<string, unknown>) => {
      if (args?.detailed) throw new Error('too slow');
      return (name === 'get_sleep_data' ? { dailySleepDTO: { sleepTimeSeconds: 27000 }, sleepLevels: '[44 items omitted]' } : {}) as T;
    };
    await expect(syncOlderDays(ctx.db, call, 3)).rejects.toThrow('too slow');
    expect(await dates()).toEqual(['2030-03-10']);
  });

  it('waits for the first sync and for a first activity', async () => {
    await ctx.db.prepare('DELETE FROM activities').run();
    expect(await syncOlderDays(ctx.db, garmin().call, 3)).toBe(0);
    await ctx.db.prepare('DELETE FROM days').run();
    await seedActivities(ctx.db, [run('first', '2030-03-05')]);
    expect(await syncOlderDays(ctx.db, garmin().call, 3)).toBe(0);
  });
});
