// When a phone notice is worth sending. Rules, not AI: a single bad night never counts.
import { loadZone } from './today-cards';
import type { SleepGoal } from './sleep-goals';

export type RecoveryAlert = 'hrv' | 'sleep' | 'load';
export type RecoveryFacts = {
  hrvWeekly: number | null;
  hrvRange: readonly [number, number] | null;
  /** Oldest first, ending last night. */
  sleepScores: (number | null)[];
  loadRatio: number | null;
};

const POOR_NIGHTS = 3;
const POOR_SCORE = 60;
const REMINDER_MINUTES = 60;
const DAY_MINUTES = 24 * 60;

export function recoveryAlerts({ hrvWeekly, hrvRange, sleepScores, loadRatio }: RecoveryFacts): RecoveryAlert[] {
  const lastNights = sleepScores.slice(-POOR_NIGHTS);
  const alerts: RecoveryAlert[] = [];
  if (hrvWeekly !== null && hrvRange && hrvWeekly < hrvRange[0]) alerts.push('hrv');
  if (lastNights.length === POOR_NIGHTS && lastNights.every((s) => s !== null && s < POOR_SCORE)) alerts.push('sleep');
  if (loadRatio !== null && loadZone(loadRatio) === 'high') alerts.push('load');
  return alerts;
}

function minutesOf(hhmm: string): number {
  const [h, m] = hhmm.split(':').map(Number) as [number, number];
  return h * 60 + m;
}

const clockOf = (minutes: number) => {
  const m = ((minutes % DAY_MINUTES) + DAY_MINUTES) % DAY_MINUTES;
  return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
};

/** The bedtime goal or, without one, the hour that leaves the hours goal before the wake goal. */
export function targetBedtime(goals: SleepGoal[]): string | null {
  const target = (kind: SleepGoal['kind']) => goals.find((g) => g.kind === kind)?.target;
  const bedtime = target('bedtime');
  if (typeof bedtime === 'string') return bedtime;
  const wake = target('wake');
  const hours = target('hours');
  return typeof wake === 'string' && typeof hours === 'number' ? clockOf(minutesOf(wake) - Math.round(hours * 60)) : null;
}

/** Minutes left until bedtime when the reminder is due (the hour before it); null the rest of the day. */
export function bedtimeReminder(bedtime: string, now: string): number | null {
  const left = (minutesOf(bedtime) - minutesOf(now) + DAY_MINUTES) % DAY_MINUTES;
  return left > 0 && left <= REMINDER_MINUTES ? left : null;
}
