const GYM_SESSIONS_FOR_WEEK = 4;

/** Consecutive weeks (newest first) with at least 4 of the 5 gym sessions. */
export function gymStreak(sessionsPerWeekNewestFirst: number[]): number {
  const broken = sessionsPerWeekNewestFirst.findIndex((n) => n < GYM_SESSIONS_FOR_WEEK);
  return broken === -1 ? sessionsPerWeekNewestFirst.length : broken;
}
