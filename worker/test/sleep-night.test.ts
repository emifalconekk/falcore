import { addDays } from '@panel/core';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { dayRow } from '../src/sync/garmin-map';
import { buildSleep } from '../src/views/sleep';
import { freshDb } from './helpers/db';
import { day, seedDays, seedProfile } from './helpers/seed';

// 23:00 local is 02:00 GMT in Montevideo (UTC-3).
const GMT = Date.parse('2030-03-06T02:00:00Z');
const LOCAL = GMT - 3 * 3_600_000;

describe('a night from Garmin', () => {
  it('keeps the stages segment by segment, in local time, and how many times you woke up', () => {
    const row = dayRow('2030-03-06', {
      dailySleepDTO: { sleepTimeSeconds: 3600, sleepStartTimestampGMT: GMT, sleepStartTimestampLocal: LOCAL, awakeCount: 2 },
      sleepLevels: [
        { startGMT: '2030-03-06T02:00:00.0', endGMT: '2030-03-06T02:40:00.0', activityLevel: 1 },
        { startGMT: '2030-03-06T02:40:00.0', endGMT: '2030-03-06T03:30:00.0', activityLevel: 0 },
        { startGMT: '2030-03-06T03:30:00.0', endGMT: '2030-03-06T03:35:00.0', activityLevel: 3 },
        { startGMT: '2030-03-06T03:35:00.0', endGMT: '2030-03-06T04:00:00.0', activityLevel: 2 },
      ],
    }, null, null, 'now');
    expect(JSON.parse(row.sleep_levels!)).toEqual([
      { start: '23:00', end: '23:40', stage: 'light' },
      { start: '23:40', end: '00:30', stage: 'deep' },
      { start: '00:30', end: '00:35', stage: 'awake' },
      { start: '00:35', end: '01:00', stage: 'rem' },
    ]);
    expect(row.awake_count).toBe(2);
  });
});

describe('the Sleep tab', () => {
  let ctx: Awaited<ReturnType<typeof freshDb>>;
  beforeAll(async () => {
    ctx = await freshDb();
    await seedProfile(ctx.db);
    const starts = ['23:30', '00:30', '00:00', '23:50', '00:10', '00:00', '00:20', '23:40'];
    await seedDays(ctx.db, starts.map((s, i) => day(addDays('2030-02-27', i), {
      sleep_seconds: 7 * 3600, sleep_score: 80, sleep_start: `2030-01-01T${s}:00`, resting_hr: 48 + i, hrv_last_night: 60 + i,
      hrv_balanced_low: 55, hrv_balanced_high: 70, body_battery_charged: 60 + i, awake_count: 1, sleep_levels: JSON.stringify([{ start: s, end: '07:00', stage: 'light' }]),
    })));
  });
  afterAll(async () => { await ctx.dispose(); });

  it('the night has its stages, wake-ups and Body Battery, with HRV and resting HR against your normal range', async () => {
    const sleep = await buildSleep(ctx.db, '2030-03-06');
    expect(sleep.lastNight).toMatchObject({ date: '2030-03-06', awakeCount: 1, bodyBatteryCharged: 67, levels: [{ start: '23:40', end: '07:00', stage: 'light' }] });
    expect(sleep.ranges.hrv).toEqual({ low: 55, high: 70 });
    expect(sleep.ranges.restingHr).toEqual({ low: 49, high: 54 });
  });

  it('the trend has the month and how regular the bedtime is; no schedule plan or streaks', async () => {
    const sleep = await buildSleep(ctx.db, '2030-03-06');
    expect(sleep.month).toHaveLength(8);
    expect(sleep.regularity).toBe(15);
    expect(sleep).not.toHaveProperty('schedule');
    expect(sleep).not.toHaveProperty('streaks');
  });
});
