import { addDays, exerciseHistory, type ExerciseSession, type GymEntry } from '@panel/core';
import { readSetting } from './profile';
import { gymBetween } from './queries';
// Names of openGym's built-in exercises (its EXDB, id → name): its API only returns the custom ones.
import CATALOGUE from '../sync/opengym-catalog.json';
// Body part of each of those exercises, also from its EXDB.
import BODY_PARTS from '../sync/opengym-body-parts.json';

export type GymNames = Record<string, string>;

export const gymNames = async (db: D1Database): Promise<GymNames> => (await readSetting<GymNames>(db, 'gym_names')) ?? {};
export const catalogueName = (id: string): string | undefined => (CATALOGUE as GymNames)[id];
export const exerciseName = (names: GymNames, id: string) => names[id] ?? catalogueName(id) ?? `Ejercicio ${id}`;
/** The openGym body part of an exercise: the one Emilio gave his own exercises, else the catalogue's. */
export const bodyPart = (custom: Record<string, string>, id: string): string | undefined => custom[id] ?? (BODY_PARTS as Record<string, string>)[id];

const HISTORY_DAYS = 180;
const HISTORY_MAX = 6;

/** The last sessions of one exercise, newest first. */
export async function exerciseSessions(db: D1Database, exerciseId: string, today: string): Promise<ExerciseSession[]> {
  const sessions = await gymBetween(db, addDays(today, -HISTORY_DAYS), today);
  return exerciseHistory(sessions.map((s) => ({ date: s.date, entries: JSON.parse(s.entries) as GymEntry[] })), exerciseId, HISTORY_MAX);
}

/** Gym sessions as the coach reads them: each exercise by name, each set as "kg×reps". */
export async function gymForCoach(db: D1Database, from: string, to: string) {
  const [sessions, names] = await Promise.all([gymBetween(db, from, to), gymNames(db)]);
  return sessions.map((s) => {
    const records = JSON.parse(s.prs) as string[];
    return {
      date: s.date,
      name: s.name,
      exercises: (JSON.parse(s.entries) as GymEntry[]).map((e) => ({
        id: e.id, name: exerciseName(names, e.id), sets: e.sets.map((set) => `${set.w}×${set.r}`), ...(records.includes(e.id) && { record: true }),
      })),
    };
  });
}
