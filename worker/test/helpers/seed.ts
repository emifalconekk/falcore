import { writeSetting, type Profile } from '../../src/db/profile';
import type { ActivityRow, DayRow } from '../../src/db/rows';
import { upsert } from '../../src/db/upsert';
import { raceTimeForVdot, type RunStep } from '@panel/core';

// Invented athlete for tests.
export const PROFILE: Profile = {
  maxHr: 195,
  zoneFloors: [125, 145, 165, 180],
  easyHr: [125, 145],
  paceAtHr: 140,
  warmup: { streetTrotMinutes: 12, easyHr: [125, 145], treadmillWalk: 'caminata a 5 km/h' },
  gymSplit: { mon: 'Pierna', tue: 'Pull', thu: 'Push', fri: 'Pull', sun: 'Push' },
};

export async function seedProfile(db: D1Database, profile: Profile = PROFILE) {
  await writeSetting(db, 'profile', profile);
}

export function day(date: string, values: Partial<DayRow> = {}): Partial<DayRow> {
  return { date, synced_at: `${date}T10:00:00Z`, ...values };
}

export async function seedDays(db: D1Database, rows: Partial<DayRow>[]) {
  await db.batch(rows.map((r) => upsert(db, 'days', 'date', r)));
}

export function run(id: string, date: string, values: Partial<ActivityRow> = {}): Partial<ActivityRow> {
  return {
    id,
    date,
    start_local: `${date}T20:00:00`,
    sport: 'run',
    surface: 'street',
    name: 'Carrera',
    distance_m: 6000,
    duration_s: 2400,
    avg_hr: 140,
    training_load: 60,
    ...values,
  };
}

/** Laps of a hard 5K without pauses that proves this VDOT. */
export const hardLaps = (vdot: number) =>
  JSON.stringify([{ intensityType: 'ACTIVE', wktStepIndex: 0, distance: 5000, duration: raceTimeForVdot(5000, vdot), averageHR: 175 }]);

export async function seedActivities(db: D1Database, rows: Partial<ActivityRow>[]) {
  await db.batch(rows.map((r) => upsert(db, 'activities', 'id', r)));
}

export async function seedPlan(db: D1Database, rows: { id: string; date: string; kind: string; title: string; main: RunStep[] }[]) {
  await db.batch(
    rows.map((r) => upsert(db, 'plan_sessions', 'id', { id: r.id, date: r.date, kind: r.kind, title: r.title, detail: JSON.stringify(r.main), status: 'planned' })),
  );
}

export async function seedGoal(db: D1Database, goal: { kind: 'race' | 'wake'; distance_m?: number; target_s?: number; date?: string; surface?: string; wake_time?: string }) {
  await db
    .prepare('INSERT INTO goals (kind, distance_m, target_s, date, surface, wake_time, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)')
    .bind(goal.kind, goal.distance_m ?? null, goal.target_s ?? null, goal.date ?? null, goal.surface ?? null, goal.wake_time ?? null, '2030-01-01T00:00:00Z')
    .run();
}
