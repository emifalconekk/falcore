import {
  addDays,
  bestRunWindow,
  calorieGoal,
  loadSeries,
  mondayOf,
  shouldSuggestWalk,
  weekdayOf,
  type HourForecast,
  type DayTrend,
  type TodayView,
} from '@panel/core';
import { readProfile, readSetting } from '../db/profile';
import { activitiesBetween, allGoals, daysBetween, gymBetween, lastSyncAt, planBetween, threadIdFor } from '../db/queries';
import type { ActivityRow, DayRow } from '../db/rows';
import { currentVdot, goalView, sessionView } from './shared';

const WEEKDAY_KEYS = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'] as const;
const HARD_KINDS = new Set(['quality', 'long', 'test']);

function average(values: (number | null)[]): number | null {
  const present = values.filter((v): v is number => v !== null);
  return present.length ? present.reduce((a, b) => a + b, 0) / present.length : null;
}

function dailyLoads(runs: ActivityRow[], from: string, to: string) {
  const byDate = new Map<string, number>();
  for (const r of runs) byDate.set(r.date, (byDate.get(r.date) ?? 0) + (r.training_load ?? 0));
  const days = [];
  for (let d = from; d <= to; d = addDays(d, 1)) days.push({ date: d, load: byDate.get(d) ?? 0 });
  return days;
}

function widgets(day: DayRow | undefined, lastWeek: DayRow[], vdot: number | null, loadRatio: number | null): TodayView['widgets'] {
  return {
    sleepScore: day?.sleep_score ?? null,
    sleepHours: day?.sleep_seconds ? day.sleep_seconds / 3600 : null,
    bodyBattery: day?.body_battery_high ?? null,
    restingHr: day?.resting_hr ?? null,
    restingHrBaseline: average(lastWeek.map((d) => d.resting_hr)),
    hrv: day?.hrv_last_night ?? null,
    hrvWeekly: day?.hrv_weekly ?? null,
    hrvRange: day?.hrv_balanced_low && day.hrv_balanced_high ? [day.hrv_balanced_low, day.hrv_balanced_high] : null,
    vdot,
    loadRatio,
    steps: day?.steps ?? null,
  };
}

const TREND_DAYS = 14;

function trend(d: DayRow): DayTrend {
  return {
    date: d.date,
    sleepScore: d.sleep_score,
    sleepHours: d.sleep_seconds ? d.sleep_seconds / 3600 : null,
    bedtime: d.sleep_start?.slice(11, 16) ?? null,
    hrv: d.hrv_last_night,
    hrvLow: d.hrv_balanced_low,
    hrvHigh: d.hrv_balanced_high,
    restingHr: d.resting_hr,
    batteryHigh: d.body_battery_high,
    batteryLow: d.body_battery_low,
    batteryCharged: d.body_battery_charged,
    steps: d.steps,
  };
}

export async function buildToday(db: D1Database, today: string): Promise<TodayView> {
  const profile = await readProfile(db);
  const tomorrow = addDays(today, 1);
  const [days, runs, gym, plan, goals, syncAt, forecast] = await Promise.all([
    daysBetween(db, addDays(today, -28), today),
    activitiesBetween(db, addDays(today, -60), today),
    gymBetween(db, today, today),
    planBetween(db, today, tomorrow),
    allGoals(db),
    lastSyncAt(db),
    readSetting<HourForecast[]>(db, 'forecast'),
  ]);
  const day = days.find((d) => d.date === today);
  const vdot = currentVdot(runs, today, profile);
  const loadRatio = loadSeries(dailyLoads(runs, addDays(today, -60), today)).at(-1)?.ratio ?? null;
  const runRow = plan.find((p) => p.date === today);
  const gymName = profile.gymSplit[WEEKDAY_KEYS[weekdayOf(today)]!];
  const burned = day?.calories_total ?? null;
  const goal = calorieGoal(profile.caloriePhase, days.filter((d) => d.date < today && d.calories_total).map((d) => d.calories_total!));
  const tomorrowIsHard = plan.some((p) => p.date === tomorrow && HARD_KINDS.has(p.kind));
  const isSunday = weekdayOf(today) === 0;
  const best = runRow ? bestRunWindow((forecast ?? []).filter((h) => h.time.startsWith(today))) : null;
  const weekStart = mondayOf(today);

  return {
    date: today,
    isSunday,
    sync: { lastAt: syncAt, hasToday: day !== undefined },
    widgets: widgets(day, days.filter((d) => d.date > addDays(today, -7)), vdot, loadRatio),
    run: runRow ? sessionView(runRow, profile) : null,
    gym: gymName ? { name: gymName, done: gym.length > 0 } : null,
    bestHour: best ? { time: best.time.slice(11, 16), tempC: best.tempC } : null,
    calories: { burned, goal, suggestWalk: burned !== null && shouldSuggestWalk({ burned, goal, tomorrowIsHard }) },
    goals: goals.map((g) => goalView(g, vdot)),
    weeklySummary: isSunday ? { weekStart, threadId: await threadIdFor(db, 'week', weekStart) } : null,
    history: days.filter((d) => d.date > addDays(today, -TREND_DAYS)).map(trend),
  };
}
