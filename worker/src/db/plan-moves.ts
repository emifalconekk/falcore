import { addDays, checkMove, mondayOf, weekdayOf, type MoveCheck } from '@panel/core';
import { readProfile } from './profile';
import { planBetween } from './queries';
import type { PlanRow } from './rows';

const WEEKDAY_KEYS = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'] as const;
const LEG_DAY = /pierna|leg/i;

/** Whether the plan's rules allow moving this run to `target` (no two hard days in a row, no leg day before quality). */
export async function moveCheckFor(db: D1Database, run: PlanRow, target: string, today: string): Promise<MoveCheck> {
  const monday = mondayOf(run.date);
  const [week, profile] = await Promise.all([planBetween(db, monday, addDays(monday, 6)), readProfile(db)]);
  const legDays = Array.from({ length: 7 }, (_, i) => addDays(monday, i)).filter((d) => LEG_DAY.test(profile.gymSplit[WEEKDAY_KEYS[weekdayOf(d)]!] ?? ''));
  return checkMove(run, target, week, legDays, today);
}

export async function moveSession(db: D1Database, run: PlanRow, target: string): Promise<void> {
  await db.prepare('UPDATE plan_sessions SET date = ?, moved_from = COALESCE(moved_from, ?) WHERE id = ?').bind(target, run.date, run.id).run();
}
