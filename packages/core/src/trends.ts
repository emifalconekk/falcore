// Two-week trends for the Today detail sheets.

const WEEK = 7;

function average(values: (number | null)[]): number | null {
  const present = values.filter((v): v is number => v !== null);
  return present.length ? present.reduce((a, b) => a + b, 0) / present.length : null;
}

/** Last 7 days' average minus the 7 days before; null when either week has no data. */
export function weekChange(values: (number | null)[]): number | null {
  const last = average(values.slice(-WEEK));
  const before = average(values.slice(-2 * WEEK, -WEEK));
  return last === null || before === null ? null : last - before;
}

type Night = { value: number | null; low: number | null; high: number | null };

/** How many nights the HRV sat inside that night's balanced range. */
export function nightsInRange(nights: Night[]): { inRange: number; nights: number } {
  const counted = nights.filter((n) => n.value !== null && n.low !== null && n.high !== null);
  return { inRange: counted.filter((n) => n.value! >= n.low! && n.value! <= n.high!).length, nights: counted.length };
}

// Bedtimes run from the evening into the early morning, so the day "starts" at noon for ordering.
const minutesFromNoon = (hhmm: string) => {
  const [h, m] = hhmm.split(':').map(Number) as [number, number];
  return ((h + 12) % 24) * 60 + m;
};

/** Earliest and latest time you fell asleep. */
export function bedtimeSpread(times: (string | null)[]): { earliest: string; latest: string } | null {
  const present = times.filter((t): t is string => t !== null).sort((a, b) => minutesFromNoon(a) - minutesFromNoon(b));
  return present.length ? { earliest: present[0]!, latest: present.at(-1)! } : null;
}
