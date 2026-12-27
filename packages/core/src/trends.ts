// Two-week trends for the Today detail sheets.
import { minutesAfterNoon } from './clock-time';
import { mean } from './stats';

const WEEK = 7;

/** Last 7 days' average minus the 7 days before; null when either week has no data. */
export function weekChange(values: (number | null)[]): number | null {
  const last = mean(values.slice(-WEEK));
  const before = mean(values.slice(-2 * WEEK, -WEEK));
  return last === null || before === null ? null : last - before;
}

type Night = { value: number | null; low: number | null; high: number | null };

/** How many nights the HRV sat inside that night's balanced range. */
export function nightsInRange(nights: Night[]): { inRange: number; nights: number } {
  const counted = nights.filter((n) => n.value !== null && n.low !== null && n.high !== null);
  return { inRange: counted.filter((n) => n.value! >= n.low! && n.value! <= n.high!).length, nights: counted.length };
}

/** Earliest and latest time you fell asleep. */
export function bedtimeSpread(times: (string | null)[]): { earliest: string; latest: string } | null {
  const present = times.filter((t): t is string => t !== null).sort((a, b) => minutesAfterNoon(a) - minutesAfterNoon(b));
  return present.length ? { earliest: present[0]!, latest: present.at(-1)! } : null;
}
