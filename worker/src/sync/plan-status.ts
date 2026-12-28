import { addDays } from '@panel/core';

/** Links each planned run to a run done that day; past sessions without one become missed, and past extras without one go away. */
export async function reconcilePlan(db: D1Database, today: string): Promise<void> {
  const from = addDays(today, -14);
  await db.batch([
    db
      .prepare(
        `UPDATE plan_sessions SET status = 'done', activity_id = (
           SELECT id FROM activities a WHERE a.date = plan_sessions.date AND a.sport = 'run' ORDER BY a.distance_m DESC LIMIT 1)
         WHERE date BETWEEN ? AND ? AND EXISTS (SELECT 1 FROM activities a WHERE a.date = plan_sessions.date AND a.sport = 'run')`,
      )
      .bind(from, today),
    // Only once Garmin sent a later day: until then the run may still arrive.
    db.prepare("DELETE FROM plan_sessions WHERE extra = 1 AND status != 'done' AND date < ? AND EXISTS (SELECT 1 FROM days d WHERE d.date > plan_sessions.date)").bind(today),
    db.prepare("UPDATE plan_sessions SET status = 'missed' WHERE date BETWEEN ? AND ? AND status = 'planned'").bind(from, addDays(today, -1)),
  ]);
}
