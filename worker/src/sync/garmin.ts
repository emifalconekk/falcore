import { addDays } from '@panel/core';
import { readProfile } from '../db/profile';
import { upsert } from '../db/upsert';
import type { DayRow } from '../db/rows';
import { activityRow, dayRow, type GarminActivity, type GarminHrv, type GarminSleep, type GarminSummary } from './garmin-map';
import type { ToolCaller } from './mcp-client';

export type GarminSyncResult = { days: number; activities: number; newRunIds: string[] };

async function orNull<T>(promise: Promise<T>): Promise<T | null> {
  try {
    return await promise;
  } catch {
    return null;
  }
}

async function knownIds(db: D1Database, ids: string[]): Promise<Set<string>> {
  if (ids.length === 0) return new Set();
  const { results } = await db
    .prepare(`SELECT id FROM activities WHERE id IN (${ids.map(() => '?').join(', ')})`)
    .bind(...ids)
    .all<{ id: string }>();
  return new Set(results.map((r) => r.id));
}

/** What a failed call does: `orNull` leaves its readings empty; `orFail` makes the whole day fail, to ask for it again. */
type Settle = <T>(promise: Promise<T>) => Promise<T | null>;
const orFail: Settle = (promise) => promise;

/** The night with its stages. The detail is heavy, so it is only asked for when the short answer left the stages out. */
async function nightOf(call: ToolCaller, date: string, settle: Settle): Promise<GarminSleep> {
  const night = await call<GarminSleep>('get_sleep_data', { date });
  if (typeof night.sleepLevels !== 'string') return night;
  return (await settle(call<GarminSleep>('get_sleep_data', { date, detailed: true }))) ?? night;
}

async function readDay(call: ToolCaller, date: string, settle: Settle): Promise<DayRow> {
  const [sleep, hrv, summary] = await Promise.all([
    settle(nightOf(call, date, settle)),
    settle(call<GarminHrv>('get_hrv_data', { date })),
    settle(call<GarminSummary>('get_daily_summary', { date })),
  ]);
  return dayRow(date, sleep, hrv, summary, new Date().toISOString());
}

/** Pulls the last `days` days (today included) of activities, sleep, HRV and daily totals. */
export async function syncGarmin(db: D1Database, call: ToolCaller, today: string, days: number): Promise<GarminSyncResult> {
  const profile = await readProfile(db);
  const from = addDays(today, -(days - 1));
  const activities = await call<GarminActivity[]>('get_activities_by_date', { startDate: from, endDate: today });
  const rows = activities.map((a) => activityRow(a, profile.maxHr));
  const known = await knownIds(db, rows.map((r) => r.id));
  // Analysis state belongs to the panel, so a re-sync never resets it.
  const activityStatements = rows.map(({ analyzed_at: _kept, ...row }) => upsert(db, 'activities', 'id', row));
  // Saved before reading the days: a problem with one night must not hold back a run.
  if (activityStatements.length > 0) await db.batch(activityStatements);

  const dayRows = await Promise.all(Array.from({ length: days }, (_, i) => readDay(call, addDays(from, i), orNull)));
  // A Garmin call that failed leaves its columns null: the readings the day already had stay.
  await db.batch(dayRows.map((d) => upsert(db, 'days', 'date', d, { keepKnown: true })));
  return { days: dayRows.length, activities: rows.length, newRunIds: rows.filter((r) => r.sport === 'run' && !known.has(r.id)).map((r) => r.id) };
}

/**
 * Fills the days before the first sync, `count` at a time and going back to the first stored activity. Returns how many came.
 * All of them or none: the oldest stored day says where to go on, so a day that failed cannot be skipped.
 */
export async function syncOlderDays(db: D1Database, call: ToolCaller, count: number): Promise<number> {
  const stored = await db.prepare('SELECT (SELECT MIN(date) FROM days) AS oldest, (SELECT MIN(date) FROM activities) AS start').first<{ oldest: string | null; start: string | null }>();
  if (!stored?.oldest || !stored.start) return 0;
  const { oldest, start } = stored;
  const dates = Array.from({ length: count }, (_, i) => addDays(oldest, -1 - i)).filter((date) => date >= start);
  if (!dates.length) return 0;
  const rows = await Promise.all(dates.map((date) => readDay(call, date, orFail)));
  await db.batch(rows.map((d) => upsert(db, 'days', 'date', d, { keepKnown: true })));
  return rows.length;
}
