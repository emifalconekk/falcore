export type PlannedRun = { kind: 'quality' | 'long' | 'easy'; done: boolean };

/** A running week counts when quality and long are done; at most one easy run may be missing. */
export function runningWeekDone(runs: PlannedRun[]): boolean {
  const keyDone = runs.filter((r) => r.kind !== 'easy').every((r) => r.done);
  const easyMissed = runs.filter((r) => r.kind === 'easy' && !r.done).length;
  const hasKey = runs.some((r) => r.kind === 'quality') && runs.some((r) => r.kind === 'long');
  return hasKey && keyDone && easyMissed <= 1;
}

const GYM_SESSIONS_FOR_WEEK = 4;

/** Consecutive weeks (newest first) with at least 4 of the 5 gym sessions. */
export function gymStreak(sessionsPerWeekNewestFirst: number[]): number {
  const broken = sessionsPerWeekNewestFirst.findIndex((n) => n < GYM_SESSIONS_FOR_WEEK);
  return broken === -1 ? sessionsPerWeekNewestFirst.length : broken;
}
