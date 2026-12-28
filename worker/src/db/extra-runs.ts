// Runs the athlete accepts from the chat, outside the plan. One run per day, whoever put it there.
import { addDays, checkMove, type Workout } from '@panel/core';
import { legDaysIn } from './plan-moves';
import { readProfile } from './profile';
import { activitiesBetween, planBetween } from './queries';
import type { PlanRow } from './rows';

const DAYS_AHEAD = 13;

export type DayForExtra = { free: true; replaces: PlanRow | null } | { free: false; reason: string };

/** Whether an extra can go on that day: free, or taken by another extra that is still to be run. */
export async function dayForExtra(db: D1Database, date: string, today: string): Promise<DayForExtra> {
  if (date < today || date > addDays(today, DAYS_AHEAD)) return { free: false, reason: `the date must be between today and ${addDays(today, DAYS_AHEAD)}` };
  const [[session], activities] = await Promise.all([planBetween(db, date, date), activitiesBetween(db, date, date)]);
  if (session && !session.extra) return { free: false, reason: `the plan already has "${session.title}" that day; you cannot change or add to it` };
  if (activities.some((a) => a.sport === 'run')) return { free: false, reason: 'the athlete already ran that day' };
  return { free: true, replaces: session ?? null };
}

/** The plan's rule this run would break, which for an extra is a warning: the athlete decides. */
export async function extraWarning(db: D1Database, { date, kind }: Workout, today: string): Promise<string | null> {
  const [from, to] = [addDays(date, -1), addDays(date, 1)];
  const [near, profile] = await Promise.all([planBetween(db, from, to), readProfile(db)]);
  const check = checkMove({ id: '', date, kind }, date, near.filter((r) => r.date !== date), legDaysIn(profile, [from, date]), today);
  return check.ok ? null : check.reason;
}

export async function saveExtra(db: D1Database, id: string, { date, kind, title, main }: Workout): Promise<PlanRow> {
  return (await db
    .prepare(
      `INSERT INTO plan_sessions (id, date, kind, title, detail, extra) VALUES (?, ?, ?, ?, ?, 1)
       ON CONFLICT (id) DO UPDATE SET kind = excluded.kind, title = excluded.title, detail = excluded.detail RETURNING *`,
    )
    .bind(id, date, kind, title, JSON.stringify(main))
    .first<PlanRow>())!;
}
