// A metric over a chosen period: daily for a week or a month, weekly for a year or the whole history.
import { addDays, mondayOf } from './plan';

export const PERIODS = ['week', 'month', 'year', 'all'] as const;
export type Period = (typeof PERIODS)[number];

export const SERIES_METRICS = ['hrv', 'restingHr', 'sleepScore', 'steps', 'weight', 'km', 'vdot'] as const;
export type SeriesMetric = (typeof SERIES_METRICS)[number];

export type Sample = { date: string; value: number; low?: number | null; high?: number | null };
export type SeriesPoint = { date: string; value: number | null; low: number | null; high: number | null };

/** `mean` for readings (HRV, weight), `sum` for totals (km): a missing day is no reading, or zero km. */
export type Combine = 'mean' | 'sum';

type Options = { period: Period; today: string; firstDate: string | null; combine: Combine };

const DAYS_SHOWN = { week: 7, month: 30, year: 365 } as const;

function mean(values: number[]): number | null {
  return values.length ? values.reduce((a, b) => a + b, 0) / values.length : null;
}

/** The first day the period covers. */
export function periodStart(period: Period, today: string, firstDate: string | null): string {
  return period === 'all' ? (firstDate ?? today) : addDays(today, 1 - DAYS_SHOWN[period]);
}

function bucketStarts(period: Period, today: string, firstDate: string | null): { starts: string[]; weekly: boolean } {
  const from = periodStart(period, today, firstDate);
  const weekly = period === 'year' || period === 'all';
  const starts: string[] = [];
  const step = weekly ? 7 : 1;
  for (let d = weekly ? mondayOf(from) : from; d <= today; d = addDays(d, step)) starts.push(d);
  return { starts, weekly };
}

export function periodSeries(samples: Sample[], { period, today, firstDate, combine }: Options): SeriesPoint[] {
  const { starts, weekly } = bucketStarts(period, today, firstDate);
  const byBucket = new Map<string, Sample[]>(starts.map((s) => [s, []]));
  for (const s of samples) byBucket.get(weekly ? mondayOf(s.date) : s.date)?.push(s);
  return starts.map((date) => {
    const list = byBucket.get(date)!;
    const values = list.map((s) => s.value);
    const band = (pick: (s: Sample) => number | null | undefined) => mean(list.map(pick).filter((v): v is number => typeof v === 'number'));
    return {
      date,
      value: combine === 'sum' ? values.reduce((a, b) => a + b, 0) : mean(values),
      low: band((s) => s.low),
      high: band((s) => s.high),
    };
  });
}
