import {
  addDays,
  allOutVdot,
  type Effort,
  effortVdot,
  type Lap,
  formatDuration,
  loadSeries,
  type LoadPoint,
  plannedKm,
  stepsFor,
  trainingPaces,
  type EasyPace,
  vdotFromRace,
  vdotNow,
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

export async function vdotOn(db: D1Database, profile: Profile, today: string): Promise<VdotNow | null> {
  const [runs, goals] = await Promise.all([activitiesBetween(db, addDays(today, -SHAPE_DAYS), today), allGoals(db)]);
  return vdotByDay(runs, profile, raceDays(goals))(today);
}

export async function easyPaceNow(db: D1Database, profile: Profile, today: string): Promise<EasyPace | undefined> {
  return easyPaceOf((await vdotOn(db, profile, today))?.vdot ?? null);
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
    feel: row.feel,
    rpe: row.rpe,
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

export type RaceDay = { date: string; distanceM: number | null };

/** The race goals with a day: the longest run that day is the race. */
export function raceDays(goals: GoalRow[]): RaceDay[] {
  return goals.filter((g) => g.kind === 'race' && g.date).map((g) => ({ date: g.date!, distanceM: g.distance_m }));
}

/** Training load per day of the window, rest days as zero, up to today. */
export function loadNow(runs: ActivityRow[], today: string): LoadPoint[] {
  const byDate = new Map<string, number>();
  for (const r of runs) byDate.set(r.date, (byDate.get(r.date) ?? 0) + (r.training_load ?? 0));
  const days = [];
  for (let d = addDays(today, -SHAPE_DAYS); d <= today; d = addDays(d, 1)) days.push({ date: d, load: byDate.get(d) ?? 0 });
  return loadSeries(days);
}

/** The run of each race, by id: the longest one of the day, as the warm-up may be recorded apart. */
function raceRuns(runs: ActivityRow[], races: RaceDay[]): Map<string, RaceDay> {
  return new Map(races.flatMap((race) => {
    const [longest] = runs.filter((r) => r.date === race.date).sort((a, b) => (b.distance_m ?? 0) - (a.distance_m ?? 0));
    return longest ? [[longest.id, race] as const] : [];
  }));
}

type RunEffort = Effort & { id: string };

/** What each run proved, hardest parts only. Street only: on a treadmill the watch's distance is wrong. */
function effortsOf(runs: ActivityRow[], profile: Profile, races: RaceDay[]): RunEffort[] {
  const street = runs.filter((r) => r.sport === 'run' && r.surface === 'street');
  const raced = raceRuns(street, races);
  return street.flatMap((r): RunEffort[] => {
    if (!r.laps) return [];
    const laps = JSON.parse(r.laps) as Lap[];
    const isAllOut = r.plan_kind === 'test' || raced.has(r.id);
    const exact = isAllOut ? allOutVdot(laps, raced.get(r.id)?.distanceM) : null;
    if (exact !== null) return [{ id: r.id, date: r.date, low: exact, high: exact, allOut: true }];
    const range = effortVdot(laps, hardHrOf(profile));
    return range ? [{ id: r.id, date: r.date, ...range, allOut: false }] : [];
  });
}

/** From zone 4 on, a run says how fast the athlete can go. */
const hardHrOf = (profile: Profile) => profile.zoneFloors[2];

/** The VDOT of any day, reading the laps of the runs only once. */
export function vdotByDay(runs: ActivityRow[], profile: Profile, races: RaceDay[]): (day: string) => VdotNow | null {
  const efforts = effortsOf(runs, profile, races);
  return (day) => vdotNow(efforts, day);
}

/** What each run proved by itself, by id; easy and treadmill runs have none. `runs` holds every run of its days, to tell which one was the race. */
export function runVdots(runs: ActivityRow[], profile: Profile, races: RaceDay[]): Map<string, number> {
  return new Map(effortsOf(runs, profile, races).map((e) => [e.id, vdotNow([e], e.date)!.vdot]));
}
