import {
  addDays,
  allOutVdot,
  type Lap,
  formatDuration,
  loadSeries,
  type LoadPoint,
  plannedKm,
  stepsFor,
  trainingPaces,
  type EasyPace,
  vdotFromRace,
  vdotNow as qualityVdot,
  type VdotNow,
  type ActivityView,
  type GoalView,
  type PlannedSession,
  type SessionView,
  type Surface,
} from '@panel/core';
import type { Profile } from '../db/profile';
import type { ActivityRow, GoalRow, PlanRow } from '../db/rows';
import { activitiesBetween, allGoals } from '../db/queries';
import { watchSent } from '../sync/watch-sent';

/** What the watch has of a run, and whether it is still the session as planned now. */
export function watchOf(row: PlanRow): SessionView['watch'] {
  if (!row.watch_sent) return null;
  const { surface } = JSON.parse(row.watch_sent) as { surface: Surface };
  return { surface, current: row.watch_sent === watchSent(row, surface) };
}

/** The easy pace of the current VDOT; none without one. */
export function easyPaceOf(vdot: number | null): EasyPace | undefined {
  return vdot === null ? undefined : trainingPaces(vdot).easy;
}

/** How far back every screen looks for the VDOT and the load, so they all show the same number. */
export const SHAPE_DAYS = 180;

export async function vdotOn(db: D1Database, profile: Profile, today: string): Promise<number | null> {
  const [runs, goals] = await Promise.all([activitiesBetween(db, addDays(today, -SHAPE_DAYS), today), allGoals(db)]);
  return currentVdot(runs, today, profile, raceDates(goals));
}

export async function easyPaceNow(db: D1Database, profile: Profile, today: string): Promise<EasyPace | undefined> {
  return easyPaceOf(await vdotOn(db, profile, today));
}

export function sessionView(row: PlanRow, profile: Profile, easyPace?: EasyPace): SessionView {
  const session: PlannedSession = { date: row.date, kind: row.kind, title: row.title, main: JSON.parse(row.detail) };
  const street = stepsFor(session, 'street', profile.warmup);
  return {
    id: row.id,
    date: row.date,
    kind: row.kind,
    title: row.title,
    status: row.status,
    activityId: row.activity_id,
    street,
    treadmill: stepsFor(session, 'treadmill', profile.warmup, easyPace),
    km: plannedKm(street, easyPace),
    watch: watchOf(row),
    ...(row.extra && { extra: true }),
  };
}

/** paceSecPerKm comes from runPace: on a treadmill the row's own numbers give the wrong pace. */
export function activityView(row: ActivityRow, threadId: string | null, paceSecPerKm: number | null): ActivityView {
  const km = row.distance_m === null ? null : row.distance_m / 1000;
  return {
    id: row.id,
    date: row.date,
    sport: row.sport,
    surface: row.surface,
    name: row.name,
    distanceKm: km,
    durationMin: row.duration_s === null ? null : row.duration_s / 60,
    paceSecPerKm,
    avgHr: row.avg_hr,
    load: row.training_load,
    threadId,
  };
}

const RACE_LABELS: Record<number, string> = { 5000: '5K', 10000: '10K', 21097.5: 'Media' };

export function goalView(row: GoalRow, vdotNow: number | null): GoalView {
  const isRace = row.distance_m !== null && row.target_s !== null;
  const vdotNeeded = isRace ? vdotFromRace(row.distance_m!, row.target_s!) : null;
  const distance = row.distance_m === null ? '' : (RACE_LABELS[row.distance_m] ?? `${row.distance_m / 1000} km`);
  return {
    id: row.id,
    kind: row.kind,
    label: isRace ? `${distance} < ${formatDuration(row.target_s!)}` : distance,
    date: row.date,
    distanceM: row.distance_m,
    targetSec: row.target_s,
    surface: row.surface,
    vdotNeeded,
    vdotNow,
    progress: vdotNeeded && vdotNow ? Math.min(1, vdotNow / vdotNeeded) : null,
  };
}

/** Days of the race goals: a run that day is a race. */
export function raceDates(goals: GoalRow[]): string[] {
  return goals.filter((g) => g.kind === 'race' && g.date).map((g) => g.date!);
}

/** Training load per day of the window, rest days as zero, up to today. */
export function loadNow(runs: ActivityRow[], today: string): LoadPoint[] {
  const byDate = new Map<string, number>();
  for (const r of runs) byDate.set(r.date, (byDate.get(r.date) ?? 0) + (r.training_load ?? 0));
  const days = [];
  for (let d = addDays(today, -SHAPE_DAYS); d <= today; d = addDays(d, 1)) days.push({ date: d, load: byDate.get(d) ?? 0 });
  return loadSeries(days);
}

/** The race of each race day: its longest run, as the warm-up may be recorded apart. */
function raceRuns(runs: ActivityRow[], raceDates: string[]): Set<string> {
  const longest = raceDates.map((date) => runs.filter((r) => r.date === date).sort((a, b) => (b.distance_m ?? 0) - (a.distance_m ?? 0))[0]);
  return new Set(longest.flatMap((r) => (r ? [r.id] : [])));
}

/**
 * Current running shape: the last test or race of 6 weeks by its real time or, without one, its quality sessions, calibrated.
 * Street only: on a treadmill the watch's distance is wrong.
 */
export function currentVdotDetail(runs: ActivityRow[], today: string, profile: Profile, raceDates: string[]): VdotNow | null {
  const street = runs.filter((r) => r.sport === 'run' && r.surface === 'street' && r.duration_s !== null);
  const races = raceRuns(street, raceDates);
  const samples = street.flatMap((r) => {
    const isAllOut = r.plan_kind === 'test' || races.has(r.id);
    const allOut = isAllOut && r.laps ? allOutVdot(JSON.parse(r.laps) as Lap[]) : null;
    const vdot = r.effective_vdot ?? allOut;
    return vdot === null ? [] : [{ date: r.date, vdot, durationSec: r.duration_s!, counts: isAllOut || r.plan_kind === 'quality', allOut }];
  });
  return qualityVdot(samples, today, profile.vdotCalibration);
}

export function currentVdot(runs: ActivityRow[], today: string, profile: Profile, raceDates: string[]): number | null {
  return currentVdotDetail(runs, today, profile, raceDates)?.vdot ?? null;
}
