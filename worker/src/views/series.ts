import { addDays, mondayOf, periodSeries, periodStart, type Combine, type Period, type Sample, type SeriesMetric, type SeriesView } from '@panel/core';
import { readProfile } from '../db/profile';
import { activitiesBetween, allGoals, daysBetween } from '../db/queries';
import type { DayRow } from '../db/rows';
import { raceDays, vdotByDay } from './shared';

const COMBINE: Record<SeriesMetric, Combine> = { hrv: 'mean', restingHr: 'mean', sleepScore: 'mean', steps: 'mean', weight: 'mean', vdot: 'mean', km: 'sum' };

const BEFORE_ANY_DATA = '0000-01-01';

type Reader = (db: D1Database, from: string, today: string) => Promise<Sample[]>;

const withValue = (s: { date: string; value: number | null }): s is Sample => s.value !== null;

function dayMetric(read: (d: DayRow) => { value: number | null; low?: number | null; high?: number | null }): Reader {
  return async (db, from, today) => (await daysBetween(db, from, today)).map((d) => ({ date: d.date, ...read(d) })).filter(withValue);
}

const READERS: Record<SeriesMetric, Reader> = {
  hrv: dayMetric((d) => ({ value: d.hrv_last_night, low: d.hrv_balanced_low, high: d.hrv_balanced_high })),
  restingHr: dayMetric((d) => ({ value: d.resting_hr })),
  sleepScore: dayMetric((d) => ({ value: d.sleep_score })),
  steps: dayMetric((d) => ({ value: d.steps })),
  weight: async (db, from, today) => {
    const { results } = await db.prepare('SELECT date, kg AS value FROM weights WHERE date BETWEEN ? AND ? ORDER BY date').bind(from, today).all<Sample>();
    return results;
  },
  km: async (db, from, today) =>
    (await activitiesBetween(db, from, today)).filter((a) => a.sport === 'run').map((a) => ({ date: a.date, value: (a.distance_m ?? 0) / 1000 })),
  // Each day's VDOT looks back at the runs before it, so read them all.
  vdot: async (db, from, today) => {
    const [profile, runs, goals] = await Promise.all([readProfile(db), activitiesBetween(db, BEFORE_ANY_DATA, today), allGoals(db)]);
    const vdotOn = vdotByDay(runs, profile, raceDays(goals));
    const firstRun = runs[0]?.date ?? today;
    const samples = [];
    for (let d = from > firstRun ? from : firstRun; d <= today; d = addDays(d, 1)) samples.push({ date: d, value: vdotOn(d)?.vdot ?? null });
    return samples.filter(withValue);
  },
};

export async function buildSeries(db: D1Database, metric: SeriesMetric, period: Period, today: string): Promise<SeriesView> {
  // From the period's first Monday, so a weekly chart's first week is whole.
  const from = period === 'all' ? BEFORE_ANY_DATA : mondayOf(periodStart(period, today, null));
  const samples = await READERS[metric](db, from, today);
  const firstDate = samples[0]?.date ?? null;
  return { metric, period, points: periodSeries(samples, { period, today, firstDate, combine: COMBINE[metric] }) };
}
