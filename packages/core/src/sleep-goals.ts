// Sleep goals: whether each night met them, and how the last week went.
export const SLEEP_GOAL_KINDS = ['bedtime', 'wake', 'hours', 'score', 'regularity'] as const;
export type SleepGoalKind = (typeof SLEEP_GOAL_KINDS)[number];

/** Bedtime and wake are "HH:MM"; hours, score and regularity (window in minutes) are numbers. */
export type SleepGoal = { kind: SleepGoalKind; target: string | number };
export type GoalNight = { date: string; start: string | null; end: string | null; hours: number | null; score: number | null };
export type SleepGoalProgress = { week: { date: string; met: boolean | null }[]; met: number; nights: number; streak: number };

const DAY_MINUTES = 24 * 60;
const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;
const WEEK = 7;

/** Minutes after noon, so the night reads in order: 23:50 comes before 00:30. */
function nightMinutes(hhmm: string): number {
  const [h, m] = hhmm.split(':').map(Number) as [number, number];
  return ((h + 12) % 24) * 60 + m;
}

/** Mean clock time, treating times after noon as the evening before (23:50 and 00:10 average to 00:00). */
export function meanClock(times: (string | null)[]): string | null {
  const minutes = times.filter((t): t is string => t !== null).map(nightMinutes);
  if (!minutes.length) return null;
  const total = (Math.round(minutes.reduce((a, b) => a + b, 0) / minutes.length) + 12 * 60) % DAY_MINUTES;
  return `${String(Math.floor(total / 60)).padStart(2, '0')}:${String(total % 60).padStart(2, '0')}`;
}

export function validSleepTarget(kind: SleepGoalKind, target: unknown): boolean {
  if (kind === 'bedtime' || kind === 'wake') return typeof target === 'string' && TIME.test(target);
  if (typeof target !== 'number' || !Number.isFinite(target)) return false;
  if (kind === 'hours') return target >= 4 && target <= 12;
  if (kind === 'score') return Number.isInteger(target) && target >= 1 && target <= 100;
  return Number.isInteger(target) && target >= 5 && target <= 120;
}

/** `usualBedtime` is your mean bedtime, for regularity. Null when the night lacks the number. */
export function nightMeetsGoal(goal: SleepGoal, night: GoalNight, usualBedtime: string | null): boolean | null {
  const t = goal.target;
  switch (goal.kind) {
    case 'bedtime': return night.start === null ? null : nightMinutes(night.start) <= nightMinutes(t as string);
    case 'wake': return night.end === null ? null : nightMinutes(night.end) <= nightMinutes(t as string);
    case 'hours': return night.hours === null ? null : night.hours >= (t as number);
    case 'score': return night.score === null ? null : night.score >= (t as number);
    case 'regularity':
      return night.start === null || usualBedtime === null ? null : Math.abs(nightMinutes(night.start) - nightMinutes(usualBedtime)) <= (t as number);
  }
}

/** `nights` oldest first, ending last night; the streak skips nights with no data. */
export function sleepGoalProgress(goal: SleepGoal, nights: GoalNight[]): SleepGoalProgress {
  const usual = meanClock(nights.map((n) => n.start));
  const results = nights.map((n) => ({ date: n.date, met: nightMeetsGoal(goal, n, usual) }));
  const week = results.slice(-WEEK);
  const known = results.filter((r) => r.met !== null).reverse();
  const broken = known.findIndex((r) => !r.met);
  return {
    week,
    met: week.filter((r) => r.met).length,
    nights: week.filter((r) => r.met !== null).length,
    streak: broken === -1 ? known.length : broken,
  };
}
