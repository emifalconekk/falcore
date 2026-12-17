import { addDays, alertsByDay, weekdayOf, type CalendarDay, type HourForecast } from '@panel/core';
import { moveOptions } from '../db/plan-moves';
import { readProfile, readSetting } from '../db/profile';
import { activitiesBetween, gymBetween, planBetween } from '../db/queries';
import { runPace } from './run-pace';
import { activityView, easyPaceNow, sessionView } from './shared';

const WEEKDAY_KEYS = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'] as const;

/** `moves: false` skips the move options, one query per run to do: the month grid does not show them, the day does. */
export async function buildCalendar(db: D1Database, from: string, to: string, today: string, { moves = true } = {}): Promise<CalendarDay[]> {
  const [profile, forecast] = await Promise.all([readProfile(db), readSetting<HourForecast[]>(db, 'forecast')]);
  const alerts = alertsByDay(forecast ?? []);
  const easyPace = await easyPaceNow(db, profile, today);
  const [plan, acts, gym] = await Promise.all([planBetween(db, from, to), activitiesBetween(db, from, to), gymBetween(db, from, to)]);
  const days: CalendarDay[] = [];
  for (let d = from; d <= to; d = addDays(d, 1)) {
    const run = plan.find((p) => p.date === d);
    days.push({
      date: d,
      run: run ? sessionView(run, profile, easyPace) : null,
      gym: profile.gymSplit[WEEKDAY_KEYS[weekdayOf(d)]!] ?? null,
      done: { runs: await Promise.all(acts.filter((a) => a.date === d && a.sport === 'run').map(async (a) => activityView(a, null, await runPace(db, a)))), gym: gym.some((g) => g.date === d) },
      alerts: alerts[d] ?? [],
      moveOptions: moves && run?.status === 'planned' && d >= today ? await moveOptions(db, run, today, alerts) : [],
    });
  }
  return days;
}
