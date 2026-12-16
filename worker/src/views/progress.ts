import {
  addDays,
  formatDuration,
  gymStreak,
  kmhFromPace,
  loadSeries,
  longRunCapKm,
  mondayOf,
  paceAtHeartRate,
  RACE_DISTANCES_M, PREDICTION_DISTANCES_M,
  raceTimeForVdot,
  trainingPaces,
  type ProgressView,
} from '@panel/core';
import { readProfile, type Profile } from '../db/profile';
import { activitiesBetween, allGoals, gymBetween } from '../db/queries';
import type { ActivityRow, GymRow } from '../db/rows';
import { currentVdot, currentVdotDetail, goalView, raceDates } from './shared';
import { raceGoalView, sleepGoalDetails } from './goals';

const HISTORY_DAYS = 180;
const WEEKS_SHOWN = 12;

export function weekStarts(today: string, count: number): string[] {
  const last = mondayOf(today);
  return Array.from({ length: count }, (_, i) => addDays(last, -7 * (count - 1 - i)));
}

function paceRows(vdot: number, profile: Profile): ProgressView['running']['paces'] {
  const p = trainingPaces(vdot);
  const pace = (s: number) => `${formatDuration(s)}/km`;
  const kmh = (s: number) => `${kmhFromPace(s).toFixed(1).replace('.', ',')} km/h`;
  const [, z3, z4, z5] = profile.zoneFloors;
  return [
    { label: 'Suave', street: `${pace(p.easy.fast)}–${pace(p.easy.slow)}`, treadmill: 'por pulso', hr: `${profile.easyHr[0]}–${profile.easyHr[1]}` },
    { label: 'Umbral', street: pace(p.threshold), treadmill: kmh(p.threshold), hr: `${z4}–${z5 - 1}` },
    { label: 'VO2max', street: pace(p.interval), treadmill: kmh(p.interval), hr: `${z5}+` },
    { label: 'Maratón', street: pace(p.marathon), treadmill: kmh(p.marathon), hr: `${z3}–${z4 - 1}` },
  ];
}

function monthlyPaceAtHr(runs: ActivityRow[], profile: Profile) {
  const byMonth = new Map<string, { paceSecPerKm: number; avgHr: number }[]>();
  for (const r of runs) {
    if (r.sport !== 'run' || !r.distance_m || !r.duration_s || !r.avg_hr || r.surface === 'treadmill') continue;
    const month = r.date.slice(0, 7);
    byMonth.set(month, [...(byMonth.get(month) ?? []), { paceSecPerKm: r.duration_s / (r.distance_m / 1000), avgHr: r.avg_hr }]);
  }
  return [...byMonth.entries()]
    .map(([month, list]) => ({ month, secPerKm: paceAtHeartRate(list, profile.paceAtHr, profile.easyHr) }))
    .filter((m): m is { month: string; secPerKm: number } => m.secPerKm !== null)
    .sort((a, b) => a.month.localeCompare(b.month));
}

function vdotSeries(runs: ActivityRow[], profile: Profile, today: string, races: string[]) {
  return weekStarts(today, WEEKS_SHOWN)
    .map((week) => ({ date: week, vdot: currentVdot(runs, addDays(week, 6), profile, races) }))
    .filter((p): p is { date: string; vdot: number } => p.vdot !== null);
}

function gymSection(gym: GymRow[], today: string): ProgressView['gym'] {
  const weeks = weekStarts(today, WEEKS_SHOWN);
  const perWeek = weeks.map((w) => ({ weekStart: w, sessions: gym.filter((g) => mondayOf(g.date) === w).length }));
  // The current week is still open, so the streak counts from the last finished week.
  const finished = perWeek.slice(0, -1).reverse().map((w) => w.sessions);
  return {
    streak: gymStreak(finished),
    perWeek,
    recent: [...gym].reverse().slice(0, 10).map((g) => ({ id: g.id, date: g.date, name: g.name, sets: g.sets })),
  };
}

export async function buildProgress(db: D1Database, today: string): Promise<ProgressView> {
  const profile = await readProfile(db);
  const from = addDays(today, -HISTORY_DAYS);
  const [all, gym, goals] = await Promise.all([activitiesBetween(db, from, today), gymBetween(db, from, today), allGoals(db)]);
  const runs = all.filter((a) => a.sport === 'run');
  const races = raceDates(goals);
  const now = currentVdotDetail(runs, today, profile, races);
  const vdot = now?.vdot ?? null;
  const loads = new Map<string, number>();
  for (const r of runs) loads.set(r.date, (loads.get(r.date) ?? 0) + (r.training_load ?? 0));
  const weekly = vdotSeries(runs, profile, today, races);
  const days = [];
  for (let d = addDays(today, -HISTORY_DAYS); d <= today; d = addDays(d, 1)) days.push({ date: d, load: loads.get(d) ?? 0 });

  return {
    running: {
      vdot,
      vdotStale: now?.stale ?? false,
      vdotFrom: now?.from ?? null,
      vdotSeries: weekly,
      load: loadSeries(days).slice(-56),
      predictions: vdot
        ? Object.entries(RACE_DISTANCES_M).map(([label, meters]) => ({ label, seconds: raceTimeForVdot(meters, vdot) }))
        : [],
      predictionSeries: weekly.map((p) => ({
        date: p.date,
        times: Object.entries(PREDICTION_DISTANCES_M).map(([label, meters]) => ({ label, seconds: raceTimeForVdot(meters, p.vdot) })),
      })),
      paces: vdot ? paceRows(vdot, profile) : [],
      paceAt145: monthlyPaceAtHr(runs, profile),
      kmPerWeek: weekStarts(today, WEEKS_SHOWN).map((w) => ({
        weekStart: w,
        km: runs.filter((r) => mondayOf(r.date) === w).reduce((sum, r) => sum + (r.distance_m ?? 0) / 1000, 0),
      })),
      longRunCapKm: longRunCapKm(runs.map((r) => ({ date: r.date, distanceKm: (r.distance_m ?? 0) / 1000 })), today),
    },
    gym: gymSection(gym, today),
    goals: goals.map((g) => goalView(g, vdot)),
    races: goals.map((g) => {
      const startVdot = currentVdot(runs, g.created_at.slice(0, 10), profile, races) ?? weekly[0]?.vdot ?? null;
      return raceGoalView(g, goalView(g, vdot), runs, weekly, today, startVdot);
    }),
    sleepGoals: await sleepGoalDetails(db, today),
  };
}
