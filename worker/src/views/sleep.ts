import { addDays, bedtimeDeviation, meanClock, normalRange, sleepGoalProgress, type NightView, type SleepLevel, type SleepView } from '@panel/core';
import { daysBetween } from '../db/queries';
import type { DayRow } from '../db/rows';
import { sleepGoals } from '../db/sleep-goals';

const GOOD_SCORE = 80;
const WINDOW_DAYS = 28;

export function night(d: DayRow): NightView {
  const stages =
    d.deep_seconds !== null && d.light_seconds !== null && d.rem_seconds !== null
      ? { deep: d.deep_seconds / 3600, light: d.light_seconds / 3600, rem: d.rem_seconds / 3600, awake: (d.awake_seconds ?? 0) / 3600 }
      : null;
  return {
    date: d.date,
    score: d.sleep_score,
    hours: d.sleep_seconds === null ? null : d.sleep_seconds / 3600,
    stages,
    start: d.sleep_start?.slice(11, 16) ?? null,
    end: d.sleep_end?.slice(11, 16) ?? null,
    hrv: d.hrv_last_night,
    levels: d.sleep_levels ? (JSON.parse(d.sleep_levels) as SleepLevel[]) : null,
    awakeCount: d.awake_count,
    bodyBatteryCharged: d.body_battery_charged,
    restingHr: d.resting_hr,
  };
}

function mean(values: (number | null | undefined)[]): number | null {
  const present = values.filter((v): v is number => typeof v === 'number');
  return present.length ? present.reduce((a, b) => a + b, 0) / present.length : null;
}

function hrvRange(d: DayRow | undefined): SleepView['ranges']['hrv'] {
  return d?.hrv_balanced_low != null && d.hrv_balanced_high != null ? { low: d.hrv_balanced_low, high: d.hrv_balanced_high } : null;
}

export async function buildSleep(db: D1Database, today: string): Promise<SleepView> {
  const [days, goals] = await Promise.all([daysBetween(db, addDays(today, -WINDOW_DAYS), today), sleepGoals(db)]);
  const nights = days.filter((d) => d.sleep_seconds !== null).map(night);
  const week = nights.filter((n) => n.date > addDays(today, -7));
  return {
    lastNight: nights.at(-1)?.date === today ? nights.at(-1)! : null,
    week,
    averages: {
      score: mean(week.map((n) => n.score)),
      hours: mean(week.map((n) => n.hours)),
      hrv: mean(week.map((n) => n.hrv)),
      bedtime: meanClock(week.map((n) => n.start)),
      wake: meanClock(week.map((n) => n.end)),
    },
    month: nights,
    ranges: { hrv: hrvRange(days.at(-1)), restingHr: normalRange(nights.map((n) => n.restingHr)) },
    regularity: bedtimeDeviation(nights.map((n) => n.start)),
    hrvByScore: {
      good: mean(nights.filter((n) => (n.score ?? 0) >= GOOD_SCORE).map((n) => n.hrv)),
      poor: mean(nights.filter((n) => n.score !== null && n.score < GOOD_SCORE).map((n) => n.hrv)),
    },
    goals: goals.map((g) => ({ ...g, progress: sleepGoalProgress(g, nights) })),
  };
}
