import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { syncGarmin } from '../src/sync/garmin';
import type { ToolCaller } from '../src/sync/mcp-client';
import { freshDb } from './helpers/db';
import { seedProfile } from './helpers/seed';

let ctx: Awaited<ReturnType<typeof freshDb>>;
beforeAll(async () => { ctx = await freshDb(); await seedProfile(ctx.db); });
afterAll(async () => { await ctx.dispose(); });

const garmin = (answers: Record<string, unknown>): ToolCaller => async <T,>(name: string) => {
  if (name === 'get_activities_by_date') return [] as T;
  if (!(name in answers)) throw new Error('Garmin down');
  return answers[name] as T;
};

describe('a sync with part of Garmin down', () => {
  it('keeps the readings the day already had and updates the rest', async () => {
    const day = '2030-04-02';
    await syncGarmin(ctx.db, garmin({
      get_sleep_data: { dailySleepDTO: { sleepTimeSeconds: 25200, sleepScores: { overall: { value: 81 } } } },
      get_hrv_data: { hrvSummary: { lastNightAvg: 66 } },
      get_daily_summary: { totalSteps: 3000 },
    }), day, 1);
    await syncGarmin(ctx.db, garmin({ get_daily_summary: { totalSteps: 9000 } }), day, 1);
    expect(await ctx.db.prepare('SELECT sleep_score, sleep_seconds, hrv_last_night, steps FROM days WHERE date = ?').bind(day).first())
      .toEqual({ sleep_score: 81, sleep_seconds: 25200, hrv_last_night: 66, steps: 9000 });
  });
});

// The Garmin server swaps any list over 40 items for a text, unless asked for the detail.
const OMITTED = '[44 items omitted, call again with detailed=true]';
const GMT = Date.parse('2030-04-10T02:00:00Z');
const shortNight = { dailySleepDTO: { sleepTimeSeconds: 27000, sleepStartTimestampGMT: GMT, sleepStartTimestampLocal: GMT - 3 * 3_600_000 }, sleepLevels: OMITTED };
const fullNight = { ...shortNight, sleepLevels: [{ startGMT: '2030-04-10T02:00:00.0', endGMT: '2030-04-10T02:40:00.0', activityLevel: 1 }] };
const aRun = (activityId: number, date: string) => ({ activityId, name: 'Calle suave', type: 'running', startLocal: `${date} 18:40:00`, distanceKm: 5, durationMin: 32 });

describe('a night with more than 40 stages', () => {
  const garminWith = (date: string, id: number, detailed: () => unknown): ToolCaller => async <T,>(name: string, args?: Record<string, unknown>) => {
    if (name === 'get_activities_by_date') return [aRun(id, date)] as T;
    if (name === 'get_sleep_data') return (args?.detailed ? detailed() : shortNight) as T;
    throw new Error('Garmin down');
  };
  const stored = (date: string) => ctx.db.prepare('SELECT sleep_seconds, sleep_levels FROM days WHERE date = ?').bind(date).first();
  const runStored = (id: number) => ctx.db.prepare('SELECT id FROM activities WHERE id = ?').bind(String(id)).first('id');

  it('asks for the detail and stores the run and every stage', async () => {
    await syncGarmin(ctx.db, garminWith('2030-04-10', 201, () => fullNight), '2030-04-10', 1);
    expect(await runStored(201)).toBe('201');
    expect(await stored('2030-04-10')).toEqual({ sleep_seconds: 27000, sleep_levels: JSON.stringify([{ start: '23:00', end: '23:40', stage: 'light' }]) });
  });

  it('without the detail, still stores the run and the night without stages', async () => {
    await syncGarmin(ctx.db, garminWith('2030-04-11', 202, () => { throw new Error('too large'); }), '2030-04-11', 1);
    expect(await runStored(202)).toBe('202');
    expect(await stored('2030-04-11')).toEqual({ sleep_seconds: 27000, sleep_levels: null });
  });
});

it('a day that cannot be read never holds back the runs, and the sync still reports the failure', async () => {
  const broken: ToolCaller = async <T,>(name: string) =>
    (name === 'get_activities_by_date' ? [aRun(203, '2030-04-12')] : name === 'get_sleep_data' ? { dailySleepDTO: { sleepStartTimestampLocal: 'nope' } } : {}) as T;
  await expect(syncGarmin(ctx.db, broken, '2030-04-12', 1)).rejects.toThrow();
  expect(await ctx.db.prepare("SELECT id FROM activities WHERE id = '203'").first('id')).toBe('203');
});
