// What a night means against your own usual numbers.
import { meanClock } from './sleep-goals';

const MIN_VALUES = 7;

/** The middle 80 % of your recent values (10th to 90th percentile). Null with less than a week of data. */
export function normalRange(values: (number | null)[]): { low: number; high: number } | null {
  const sorted = values.filter((v): v is number => v !== null).sort((a, b) => a - b);
  if (sorted.length < MIN_VALUES) return null;
  const at = (p: number) => sorted[Math.round(p * (sorted.length - 1))]!;
  return { low: at(0.1), high: at(0.9) };
}

const minutesAfterNoon = (hhmm: string) => {
  const [h, m] = hhmm.split(':').map(Number) as [number, number];
  return ((h + 12) % 24) * 60 + m;
};

/** Regularity: on average, how many minutes you fall asleep away from your usual time. */
export function bedtimeDeviation(starts: (string | null)[]): number | null {
  const usual = meanClock(starts);
  const times = starts.filter((s): s is string => s !== null);
  if (usual === null || !times.length) return null;
  const center = minutesAfterNoon(usual);
  return Math.round(times.reduce((sum, t) => sum + Math.abs(minutesAfterNoon(t) - center), 0) / times.length);
}
