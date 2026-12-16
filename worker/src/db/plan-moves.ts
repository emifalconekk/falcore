import { addDays, checkMove, mondayOf, weekdayOf, type MoveCheck, type WeatherAlert } from '@panel/core';
import { readProfile } from './profile';
import { planBetween } from './queries';
import type { PlanRow } from './rows';

const WEEKDAY_KEYS = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'] as const;
const LEG_DAY = /pierna|leg/i;

async function weekOf(db: D1Database, run: PlanRow) {
  const monday = mondayOf(run.date);
  const [week, profile] = await Promise.all([planBetween(db, monday, addDays(monday, 6)), readProfile(db)]);
  const days = Array.from({ length: 7 }, (_, i) => addDays(monday, i));
  return { days, week, legDays: days.filter((d) => LEG_DAY.test(profile.gymSplit[WEEKDAY_KEYS[weekdayOf(d)]!] ?? '')) };
}

/** Whether the plan's rules allow moving this run to `target` (no two hard days in a row, no leg day before quality). */
export async function moveCheckFor(db: D1Database, run: PlanRow, target: string, today: string): Promise<MoveCheck> {
  const { week, legDays } = await weekOf(db, run);
  return checkMove(run, target, week, legDays, today);
}

/** The days this run can move to: the plan's rules allow it and the forecast has no alert there. */
export async function moveOptions(db: D1Database, run: PlanRow, today: string, alerts: Record<string, WeatherAlert[]>): Promise<string[]> {
  const { days, week, legDays } = await weekOf(db, run);
  return days.filter((d) => d !== run.date && !alerts[d]?.length && checkMove(run, d, week, legDays, today).ok);
}

export async function moveSession(db: D1Database, run: PlanRow, target: string): Promise<void> {
  await db.prepare('UPDATE plan_sessions SET date = ?, moved_from = COALESCE(moved_from, ?) WHERE id = ?').bind(target, run.date, run.id).run();
}
