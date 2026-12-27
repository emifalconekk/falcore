// Clock times ("HH:MM") as minutes, to compare and average them.
const DAY_MINUTES = 24 * 60;

export function minutesOf(hhmm: string): number {
  const [h, m] = hhmm.split(':').map(Number) as [number, number];
  return h * 60 + m;
}

/** The time that many minutes after midnight, past either end of the day too. */
export function clockOf(minutes: number): string {
  const m = ((Math.round(minutes) % DAY_MINUTES) + DAY_MINUTES) % DAY_MINUTES;
  return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
}

/** Minutes after noon, so a night reads in order: 23:50 comes before 00:30. */
export const minutesAfterNoon = (hhmm: string): number => (minutesOf(hhmm) + DAY_MINUTES / 2) % DAY_MINUTES;

export const clockAfterNoon = (minutes: number): string => clockOf(minutes + DAY_MINUTES / 2);
