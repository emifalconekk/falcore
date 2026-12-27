import { addDays } from '@panel/core';
import { readProfile } from '../db/profile';
import { upsert } from '../db/upsert';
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

/** The night with its stages. The detail is heavy, so it is only asked for when the short answer left the stages out. */
async function nightOf(call: ToolCaller, date: string): Promise<GarminSleep | null> {
  const night = await orNull(call<GarminSleep>('get_sleep_data', { date }));
  if (typeof night?.sleepLevels !== 'string') return night;
  return (await orNull(call<GarminSleep>('get_sleep_data', { date, detailed: true }))) ?? night;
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

  const now = new Date().toISOString();
  const dates = Array.from({ length: days }, (_, i) => addDays(from, i));
  const dayRows = await Promise.all(
    dates.map(async (date) => {
      const [sleep, hrv, summary] = await Promise.all([
        nightOf(call, date),
        orNull(call<GarminHrv>('get_hrv_data', { date })),
        orNull(call<GarminSummary>('get_daily_summary', { date })),
      ]);
      return dayRow(date, sleep, hrv, summary, now);
    }),
  );
  // A Garmin call that failed leaves its columns null: the readings the day already had stay.
  await db.batch(dayRows.map((d) => upsert(db, 'days', 'date', d, { keepKnown: true })));
  return { days: dayRows.length, activities: rows.length, newRunIds: rows.filter((r) => r.sport === 'run' && !known.has(r.id)).map((r) => r.id) };
}
