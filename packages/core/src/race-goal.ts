// How a race goal is going: when the current trend would reach it, and the runs that tried it.
import { addDays, type Surface } from './plan';

const TREND_WEEKS = 8;
const MIN_GAIN_PER_WEEK = 0.05;
const DISTANCE_TOLERANCE = 0.02;

/** Least-squares VDOT gain per week over the last weekly points. */
function weeklyGain(points: { vdot: number }[]): number | null {
  const ys = points.slice(-TREND_WEEKS).map((p) => p.vdot);
  if (ys.length < 2) return null;
  const meanX = (ys.length - 1) / 2;
  const meanY = ys.reduce((a, b) => a + b, 0) / ys.length;
  const num = ys.reduce((sum, y, x) => sum + (x - meanX) * (y - meanY), 0);
  const den = ys.reduce((sum, _y, x) => sum + (x - meanX) ** 2, 0);
  return num / den;
}

/** At the last 8 weeks' pace of improvement, when the VDOT would reach `needed`. Null when it is not improving. */
export function vdotReachDate(weekly: { date: string; vdot: number }[], needed: number, today: string): string | null {
  const now = weekly.at(-1)?.vdot;
  if (now === undefined) return null;
  if (now >= needed) return today;
  const gain = weeklyGain(weekly);
  if (gain === null || gain < MIN_GAIN_PER_WEEK) return null;
  return addDays(today, 7 * Math.ceil((needed - now) / gain - 1e-9));
}

export type RaceGoalTarget = { distanceM: number; targetSec: number; surface: Surface | null };
export type RunAtDistance = { date: string; distanceM: number; durationSec: number; surface: Surface | null };

/** Runs at the goal's distance (and surface, if it has one), timed to the exact distance; reached on the first under the target. */
export function raceAttempts(goal: RaceGoalTarget, runs: RunAtDistance[]): { attempts: { date: string; timeSec: number }[]; achievedOn: string | null } {
  const attempts = runs
    .filter((r) => Math.abs(r.distanceM - goal.distanceM) <= goal.distanceM * DISTANCE_TOLERANCE && (goal.surface === null || r.surface === goal.surface))
    .sort((a, b) => a.date.localeCompare(b.date))
    .map((r) => ({ date: r.date, timeSec: Math.round((r.durationSec * goal.distanceM) / r.distanceM) }));
  return { attempts, achievedOn: attempts.find((a) => a.timeSec <= goal.targetSec)?.date ?? null };
}
