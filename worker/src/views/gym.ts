// The gym as Progress shows it: sessions, routines, exercises and muscle groups, all from openGym's data.
import {
  addDays, bestOneRepMax, mondayOf, muscleGroup, sessionVolume, volumeChange,
  type GymEntry, type GymExerciseView, type GymRoutineView, type GymSessionDetail, type GymView,
} from '@panel/core';
import { bodyPart, exerciseName, gymNames } from '../db/gym';
import { readSetting } from '../db/profile';
import { gymBetween } from '../db/queries';
import type { GymRoutine } from '../sync/opengym';
import { weekStarts } from './progress';

const HISTORY_DAYS = 180;
const WEEKS = 8;
const SESSIONS_SHOWN = 20;

// openGym's progression rules, as its routine editor names them.
const POLICIES: Record<string, string> = {
  off: 'Sin progresión automática', linear: 'Progresión lineal', greyskull: 'Greyskull LP', double: 'Doble progresión', time: 'Sumar tiempo',
};
const policyName = (policy: string | null | undefined) => (policy ? POLICIES[policy] ?? policy : null);

type Session = { id: string; date: string; name: string; routineId: string | null; durationS: number | null; prs: string[]; entries: GymEntry[] };

export async function buildGym(db: D1Database, today: string): Promise<GymView> {
  const [rows, names, groups, routines] = await Promise.all([
    gymBetween(db, addDays(today, -HISTORY_DAYS), today),
    gymNames(db),
    readSetting<Record<string, string>>(db, 'gym_groups').then((g) => g ?? {}),
    readSetting<GymRoutine[]>(db, 'gym_routines').then((r) => r ?? []),
  ]);
  const sessions: Session[] = rows.map((r) => ({
    id: r.id, date: r.date, name: r.name, routineId: r.routine_id, durationS: r.duration_s, prs: JSON.parse(r.prs) as string[], entries: JSON.parse(r.entries) as GymEntry[],
  }));
  const name = (id: string) => exerciseName(names, id);
  const group = (id: string) => muscleGroup(bodyPart(groups, id));
  const policyOf = (id: string) => policyName(routines.find((r) => r.exercises.includes(id))?.policy);

  const sessionViews: GymSessionDetail[] = [...sessions].reverse().slice(0, SESSIONS_SHOWN).map((s) => ({
    id: s.id, date: s.date, name: s.name, routineId: s.routineId,
    durationMin: s.durationS === null ? null : Math.round(s.durationS / 60),
    volume: sessionVolume(s.entries),
    prs: s.prs.map(name),
    exercises: s.entries.map((e) => ({ id: e.id, name: name(e.id), group: group(e.id), sets: e.sets, oneRm: bestOneRepMax(e.sets), pr: s.prs.includes(e.id) })),
  }));

  const weeks = weekStarts(today, WEEKS);
  const routineViews: GymRoutineView[] = routines.map((r) => {
    const own = sessions.filter((s) => s.routineId === r.id);
    const volumes = own.map((s) => ({ date: s.date, volume: sessionVolume(s.entries) }));
    return {
      id: r.id, name: r.name, policy: policyName(r.policy),
      perWeek: own.filter((s) => s.date >= weeks[0]!).length / WEEKS,
      sessions: volumes,
      change: volumeChange(volumes),
      exercises: r.exercises.map((id) => ({ id, name: name(id) })),
    };
  });

  const ids = [...new Set(sessions.flatMap((s) => s.entries.map((e) => e.id)))];
  const exercises: GymExerciseView[] = ids.map((id) => {
    const own = sessions.filter((s) => s.entries.some((e) => e.id === id));
    return {
      id, name: name(id), group: group(id), policy: policyOf(id),
      history: own.map((s) => {
        const sets = s.entries.find((e) => e.id === id)!.sets;
        return { date: s.date, oneRm: bestOneRepMax(sets), topW: Math.max(...sets.map((x) => x.w)) };
      }),
      prs: own.filter((s) => s.prs.includes(id)).map((s) => s.date),
    };
  });

  const byGroup = new Map<string, number[]>();
  for (const s of sessions) {
    const week = weeks.indexOf(mondayOf(s.date));
    if (week < 0) continue;
    for (const e of s.entries) {
      const counts = byGroup.get(group(e.id)) ?? weeks.map(() => 0);
      counts[week]! += e.sets.length;
      byGroup.set(group(e.id), counts);
    }
  }
  const muscleGroups = [...byGroup].map(([g, sets]) => ({ group: g, sets })).sort((a, b) => b.sets.at(-1)! - a.sets.at(-1)! || a.group.localeCompare(b.group));

  return { sessions: sessionViews, routines: routineViews, exercises, muscles: { weeks, groups: muscleGroups } };
}
