// How each goal is going, for the Metas tab of Progress.
import {
  addDays, daysUntil, goalBar, goalPace, meanClock, nightMeetsGoal, raceAttempts, raceTimeForVdot, sleepGoalProgress, vdotReachDate,
  type GoalNight, type GoalView, type RaceGoalView, type SleepGoal, type SleepGoalDetail,
} from '@panel/core';
import { daysBetween } from '../db/queries';
import type { ActivityRow, GoalRow } from '../db/rows';
import { sleepGoals } from '../db/sleep-goals';
import { night } from './sleep';

const SLEEP_HISTORY_DAYS = 30;

/** `startVdot` is the VDOT the day the goal was set: the bar starts at the time it predicted. */
export function raceGoalView(
  row: GoalRow, view: GoalView, runs: ActivityRow[], weekly: { date: string; vdot: number }[], today: string, startVdot: number | null,
): RaceGoalView {
  const { distance_m: distanceM, target_s: targetSec } = row;
  if (distanceM === null || targetSec === null) {
    return { ...view, predictedSec: null, daysLeft: null, reachOn: null, attempts: [], achievedOn: null, startSec: null, bar: null, pace: null };
  }
  const { attempts } = raceAttempts(
    { distanceM, targetSec, surface: row.surface },
    runs.filter((r) => r.distance_m && r.duration_s).map((r) => ({ date: r.date, distanceM: r.distance_m!, durationSec: r.duration_s!, surface: r.surface })),
  );
  // Only a run after the goal was set reaches it.
  const since = row.created_at.slice(0, 10);
  const predictedSec = view.vdotNow === null ? null : raceTimeForVdot(distanceM, view.vdotNow);
  const startSec = startVdot === null ? null : raceTimeForVdot(distanceM, startVdot);
  const reachOn = view.vdotNeeded === null ? null : vdotReachDate(weekly, view.vdotNeeded, today);
  const achievedOn = attempts.find((a) => a.date >= since && a.timeSec <= targetSec)?.date ?? null;
  return {
    ...view,
    predictedSec,
    daysLeft: row.date === null ? null : daysUntil(today, row.date),
    reachOn,
    attempts,
    achievedOn,
    startSec,
    bar: achievedOn ? 1 : startSec === null || predictedSec === null ? null : goalBar(startSec, predictedSec, targetSec),
    pace: achievedOn ? 'green' : goalPace(reachOn, row.date),
  };
}

function valueFor(goal: SleepGoal, n: GoalNight): string | number | null {
  if (goal.kind === 'wake') return n.end;
  if (goal.kind === 'hours') return n.hours;
  if (goal.kind === 'score') return n.score;
  return n.start;
}

export async function sleepGoalDetails(db: D1Database, today: string): Promise<SleepGoalDetail[]> {
  const [goals, days] = await Promise.all([sleepGoals(db), daysBetween(db, addDays(today, -SLEEP_HISTORY_DAYS + 1), today)]);
  const nights = days.filter((d) => d.sleep_seconds !== null).map(night);
  const usual = meanClock(nights.map((n) => n.start));
  return goals.map((g) => ({
    ...g,
    progress: sleepGoalProgress(g, nights),
    history: nights.map((n) => ({ date: n.date, met: nightMeetsGoal(g, n, usual), value: valueFor(g, n) })),
  }));
}
