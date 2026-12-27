import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { syncGarmin } from '../src/sync/garmin';
import { activityRow, type GarminActivity } from '../src/sync/garmin-map';
import { mcpCaller, type ToolCaller } from '../src/sync/mcp-client';
import { syncOpenGym } from '../src/sync/opengym';
import { reconcilePlan } from '../src/sync/plan-status';
import { freshDb } from './helpers/db';
import { seedPlan, seedProfile } from './helpers/seed';

let ctx: Awaited<ReturnType<typeof freshDb>>;
beforeAll(async () => { ctx = await freshDb(); await seedProfile(ctx.db); });
afterAll(async () => { await ctx.dispose(); });

// Invented Garmin answers with the Garmin Worker's shapes.
const RESPONSES: Record<string, unknown> = {
  get_activities_by_date: [
    { activityId: 101, name: 'Calle suave', type: 'running', startLocal: '2030-03-06 19:40:00', distanceKm: 6, durationMin: 38, avgHR: 142, trainingLoad: 70 },
    { activityId: 102, name: 'Cinta', type: 'treadmill_running', startLocal: '2030-03-07 08:00:00', distanceKm: 5, durationMin: 30, avgHR: 150 },
    { activityId: 103, name: 'Pierna', type: 'strength_training', startLocal: '2030-03-07 10:00:00', durationMin: 60 },
  ],
  get_sleep_data: { dailySleepDTO: { sleepTimeSeconds: 25200, deepSleepSeconds: 5000, lightSleepSeconds: 14000, remSleepSeconds: 6200, sleepStartTimestampLocal: Date.UTC(2030, 2, 7, 0, 45), sleepEndTimestampLocal: Date.UTC(2030, 2, 7, 7, 45), sleepScores: { overall: { value: 81 } } } },
  get_hrv_data: { hrvSummary: { lastNightAvg: 66, weeklyAvg: 64, status: 'BALANCED', baseline: { balancedLow: 58, balancedUpper: 78 } } },
  get_daily_summary: { totalKilocalories: 2500, restingHeartRate: 51, bodyBatteryHighestValue: 90 },
};
const fakeGarmin: ToolCaller = async <T,>(name: string) => {
  if (!(name in RESPONSES)) throw new Error('unknown tool');
  return structuredClone(RESPONSES[name]) as T;
};

describe('activityRow', () => {
  it('maps sport, surface, pace inputs and an effective VDOT for runs', () => {
    const row = activityRow((RESPONSES.get_activities_by_date as GarminActivity[])[1]!, 195);
    expect(row).toMatchObject({ id: '102', date: '2030-03-07', sport: 'run', surface: 'treadmill', distance_m: 5000, duration_s: 1800 });
    expect(row.effective_vdot).toBeGreaterThan(30);
  });
});

describe('syncGarmin', () => {
  it('stores activities and days, reporting only runs it had not seen', async () => {
    const first = await syncGarmin(ctx.db, fakeGarmin, '2030-03-07', 2);
    expect(first).toEqual({ days: 2, activities: 3, newRunIds: ['101', '102'] });
    const day = await ctx.db.prepare("SELECT * FROM days WHERE date = '2030-03-07'").first<Record<string, unknown>>();
    expect(day).toMatchObject({ sleep_score: 81, hrv_last_night: 66, resting_hr: 51, calories_total: 2500, sleep_start: '2030-03-07T00:45:00' });
    expect((await syncGarmin(ctx.db, fakeGarmin, '2030-03-07', 2)).newRunIds).toEqual([]);
  });

  it('keeps the analysis mark on re-sync', async () => {
    await ctx.db.prepare("UPDATE activities SET analyzed_at = 'x' WHERE id = '101'").run();
    await syncGarmin(ctx.db, fakeGarmin, '2030-03-07', 2);
    expect(await ctx.db.prepare("SELECT analyzed_at FROM activities WHERE id = '101'").first('analyzed_at')).toBe('x');
  });

  it('still stores the day when one Garmin call fails', async () => {
    const flaky: ToolCaller = async <T,>(name: string) => {
      if (name === 'get_hrv_data') throw new Error('Garmin down');
      return fakeGarmin<T>(name);
    };
    await syncGarmin(ctx.db, flaky, '2030-03-09', 1);
    expect(await ctx.db.prepare("SELECT sleep_score FROM days WHERE date = '2030-03-09'").first('sleep_score')).toBe(81);
  });
});

describe('reconcilePlan', () => {
  it('marks a planned run done when a run exists that day, and past ones missed', async () => {
    await seedPlan(ctx.db, [
      { id: 's1', date: '2030-03-06', kind: 'easy', title: 'Suave', main: [] },
      { id: 's2', date: '2030-03-05', kind: 'easy', title: 'Suave', main: [] },
      { id: 's3', date: '2030-03-08', kind: 'long', title: 'Larga', main: [] },
    ]);
    await reconcilePlan(ctx.db, '2030-03-07');
    const { results } = await ctx.db.prepare('SELECT id, status, activity_id FROM plan_sessions ORDER BY id').all();
    expect(results).toEqual([
      { id: 's1', status: 'done', activity_id: '101' },
      { id: 's2', status: 'missed', activity_id: null },
      { id: 's3', status: 'planned', activity_id: null },
    ]);
  });
});

describe('mcpCaller', () => {
  it('parses the text result and raises tool errors', async () => {
    const ok = mcpCaller('https://g.test/mcp', 'k', async () => Response.json({ result: { content: [{ text: '{"a":1}' }] } }));
    expect(await ok('x')).toEqual({ a: 1 });
    const failing = mcpCaller('https://g.test/mcp', 'k', async () => Response.json({ result: { isError: true, content: [{ text: 'boom' }] } }));
    await expect(failing('x')).rejects.toThrow('boom');
    const unauthorized = mcpCaller('https://g.test/mcp', 'k', async () => new Response('', { status: 401 }));
    await expect(unauthorized('x')).rejects.toThrow('HTTP 401');
  });
});

describe('syncOpenGym', () => {
  it('stores gym workouts with their done sets', async () => {
    const state = { workouts: [{ d: new Date().toISOString().slice(0, 10), start: 1, name: 'Push', entries: [{ id: 'bench', sets: [{ done: true }, { done: true }, { done: false }] }] }, { d: '2030-01-01', entries: [] }] };
    const count = await syncOpenGym(ctx.db, 'https://gym.test/', 't', async () => Response.json({ state }));
    expect(count).toBe(1);
    expect(await ctx.db.prepare("SELECT sets FROM gym_sessions WHERE id = '1'").first('sets')).toBe(2);
  });
});

describe('sendToWatch', () => {
  it('creates the workout with the street steps and schedules it on the session day', async () => {
    const { sendToWatch } = await import('../src/sync/watch');
    const { readProfile } = await import('../src/db/profile');
    const calls: [string, Record<string, unknown> | undefined][] = [];
    const garmin: ToolCaller = async <T,>(name: string, args?: Record<string, unknown>) => {
      calls.push([name, args]);
      return (name === 'create_workout' ? { workoutId: 77 } : {}) as T;
    };
    const row = { id: 'q', date: '2030-03-06', kind: 'quality' as const, title: '5 x 3', detail: JSON.stringify([{ kind: 'run', minutes: 20, pace: ['5:00', '5:10'] }]), status: 'planned' as const, activity_id: null, moved_from: null };
    expect(await sendToWatch(garmin, row, await readProfile(ctx.db), 'street')).toBe(77);
    expect(calls[0]![1]).toMatchObject({ name: 'Calle 5 x 3 - Miercoles', sport: 'running' });
    expect((calls[0]![1]!.steps as unknown[]).length).toBe(2);
    expect(calls[1]).toEqual(['schedule_workout', { workoutId: 77, date: '2030-03-06' }]);
  });
});

describe('dailyBackup', () => {
  it('stores one copy per day with every table', async () => {
    const { dailyBackup } = await import('../src/sync/backup');
    const store = new Map<string, string>();
    const kv = {
      get: async (k: string) => (store.has(k) ? new ReadableStream() : null),
      put: async (k: string, v: string) => { store.set(k, v); },
    } as unknown as KVNamespace;
    expect(await dailyBackup(ctx.db, kv, '2030-03-07')).toBe(true);
    expect(await dailyBackup(ctx.db, kv, '2030-03-07')).toBe(false);
    const saved = JSON.parse(store.get('backup:2030-03-07')!) as { tables: Record<string, unknown[]> };
    expect(saved.tables.activities!.length).toBeGreaterThan(0);
  });

  it('leaves out only keys, sessions and logs, so a new table cannot be forgotten', async () => {
    const { dailyBackup } = await import('../src/sync/backup');
    let saved = '';
    const kv = { get: async () => null, put: async (_k: string, v: string) => { saved = v; } } as unknown as KVNamespace;
    await dailyBackup(ctx.db, kv, '2030-03-08');
    const { results } = await ctx.db.prepare("SELECT name FROM sqlite_master WHERE type = 'table'").all<{ name: string }>();
    const notCopied = results.map((t) => t.name).filter((t) => !/^(_|sqlite_)/.test(t) && !(t in JSON.parse(saved).tables));
    expect(notCopied.sort()).toEqual(['credentials', 'native_keys', 'notices_sent', 'passkey_challenges', 'sessions', 'sync_log']);
  });
});
