import {
  formatDuration,
  stepsFor,
  vdotFromRace,
  vdotShape,
  type ActivityView,
  type GoalView,
  type PlannedSession,
  type SessionView,
} from '@panel/core';
import type { Profile } from '../db/profile';
import type { ActivityRow, GoalRow, PlanRow } from '../db/rows';

export function sessionView(row: PlanRow, profile: Profile): SessionView {
  const session: PlannedSession = { date: row.date, kind: row.kind, title: row.title, main: JSON.parse(row.detail) };
  return {
    id: row.id,
    date: row.date,
    kind: row.kind,
    title: row.title,
    status: row.status,
    activityId: row.activity_id,
    street: stepsFor(session, 'street', profile.warmup),
    treadmill: stepsFor(session, 'treadmill', profile.warmup),
  };
}

export function activityView(row: ActivityRow, threadId: string | null): ActivityView {
  const km = row.distance_m === null ? null : row.distance_m / 1000;
  return {
    id: row.id,
    date: row.date,
    sport: row.sport,
    surface: row.surface,
    name: row.name,
    distanceKm: km,
    durationMin: row.duration_s === null ? null : row.duration_s / 60,
    paceSecPerKm: km && row.duration_s && row.sport === 'run' ? row.duration_s / km : null,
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

/** Current running shape: duration-weighted effective VDOT of the last 30 days, calibrated. */
export function currentVdot(runs: ActivityRow[], today: string, profile: Profile): number | null {
  const samples = runs
    .filter((r) => r.sport === 'run' && r.effective_vdot !== null && r.duration_s !== null)
    .map((r) => ({ date: r.date, vdot: r.effective_vdot!, durationSec: r.duration_s! }));
  return vdotShape(samples, today, profile.vdotCalibration);
}
