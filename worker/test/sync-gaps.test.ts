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
