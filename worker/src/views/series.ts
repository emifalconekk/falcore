import { addDays, mondayOf, periodSeries, periodStart, type Combine, type Period, type Sample, type SeriesMetric, type SeriesView } from '@panel/core';
import { readProfile } from '../db/profile';
import { activitiesBetween, allGoals, daysBetween } from '../db/queries';
import type { DayRow } from '../db/rows';
import { currentVdot, raceDates } from './shared';

const COMBINE: Record<SeriesMetric, Combine> = { hrv: 'mean', restingHr: 'mean', sleepScore: 'mean', steps: 'mean', weight: 'mean', vdot: 'mean', km: 'sum' };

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
    const [profile, runs, goals] = await Promise.all([readProfile(db), activitiesBetween(db, '0000-01-01', today), allGoals(db)]);
    const races = raceDates(goals);
    const samples = [];
    for (let d = from; d <= today; d = addDays(d, 1)) samples.push({ date: d, value: currentVdot(runs, d, profile, races) });
    return samples.filter(withValue);
  },
};

async function firstSyncedDate(db: D1Database): Promise<string | null> {
  return (await db.prepare('SELECT MIN(date) AS date FROM days').first<{ date: string | null }>())?.date ?? null;
}

export async function buildSeries(db: D1Database, metric: SeriesMetric, period: Period, today: string): Promise<SeriesView> {
  const firstDate = await firstSyncedDate(db);
  // From the period's first Monday, so a weekly chart's first week is whole.
  const samples = await READERS[metric](db, mondayOf(periodStart(period, today, firstDate)), today);
  return { metric, period, points: periodSeries(samples, { period, today, firstDate, combine: COMBINE[metric] }) };
}
