import type { ActivityRow, DayRow, GoalRow, GymRow, PlanRow } from './rows';

export async function daysBetween(db: D1Database, from: string, to: string): Promise<DayRow[]> {
  const { results } = await db.prepare('SELECT * FROM days WHERE date BETWEEN ? AND ? ORDER BY date').bind(from, to).all<DayRow>();
  return results;
}

export async function activitiesBetween(db: D1Database, from: string, to: string): Promise<ActivityRow[]> {
  const { results } = await db
    .prepare(
      `SELECT a.*, (SELECT p.kind FROM plan_sessions p WHERE p.activity_id = a.id LIMIT 1) AS plan_kind
       FROM activities a WHERE a.date BETWEEN ? AND ? ORDER BY a.start_local`,
    )
    .bind(from, to)
    .all<ActivityRow>();
  return results;
}

/** The latest activities, each with its chat and its plan session, so the list does not ask for them one by one. */
export async function recentActivities(db: D1Database, limit: number): Promise<(ActivityRow & { thread_id: string | null })[]> {
  const { results } = await db
    .prepare(
      `SELECT a.*, (SELECT t.id FROM threads t WHERE t.kind = 'workout' AND t.ref = a.id) AS thread_id,
         (SELECT p.detail FROM plan_sessions p WHERE p.activity_id = a.id LIMIT 1) AS plan_detail
       FROM activities a ORDER BY a.start_local DESC LIMIT ?`,
    )
    .bind(limit)
    .all<ActivityRow & { thread_id: string | null }>();
  return results;
}

export async function gymBetween(db: D1Database, from: string, to: string): Promise<GymRow[]> {
  const { results } = await db.prepare('SELECT * FROM gym_sessions WHERE date BETWEEN ? AND ? ORDER BY date').bind(from, to).all<GymRow>();
  return results;
}

export async function planBetween(db: D1Database, from: string, to: string): Promise<PlanRow[]> {
  const { results } = await db.prepare('SELECT * FROM plan_sessions WHERE date BETWEEN ? AND ? ORDER BY date').bind(from, to).all<PlanRow>();
  return results;
}

export async function allGoals(db: D1Database): Promise<GoalRow[]> {
  const { results } = await db.prepare("SELECT * FROM goals WHERE kind = 'race' ORDER BY date IS NULL, date").all<GoalRow>();
  return results;
}

export async function lastSyncAt(db: D1Database): Promise<string | null> {
  const row = await db.prepare("SELECT MAX(at) AS at FROM sync_log WHERE ok = 1 AND source = 'garmin'").first<{ at: string | null }>();
  return row?.at ?? null;
}

export async function threadIdFor(db: D1Database, kind: 'workout' | 'week', ref: string): Promise<string | null> {
  const row = await db.prepare('SELECT id FROM threads WHERE kind = ? AND ref = ?').bind(kind, ref).first<{ id: string }>();
  return row?.id ?? null;
}
