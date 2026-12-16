// Sleep against training, computed from stored nights, runs, plan and gym. Groups too small are not compared.
import { addDays, compareGroups, type SleepTrainingView } from '@panel/core';
import { activitiesBetween, daysBetween, gymBetween, planBetween } from '../db/queries';
import type { ActivityRow, DayRow, PlanRow } from '../db/rows';

const WINDOW_DAYS = 180;
const GOOD_NIGHT = 80;
const SIMILAR_PACE = 0.07;

const DAY_GROUPS = ['Descanso', 'Suave', 'Gimnasio', 'Calidad', 'Larga'] as const;
type DayGroup = (typeof DAY_GROUPS)[number];
const KIND_GROUP: Record<PlanRow['kind'], DayGroup> = { easy: 'Suave', quality: 'Calidad', test: 'Calidad', long: 'Larga' };
const HOUR_GROUPS = ['Mañana', 'Tarde', 'Noche'] as const;

const hourGroup = (startLocal: string) => {
  const h = Number(startLocal.slice(11, 13));
  return h < 12 ? 'Mañana' : h < 18 ? 'Tarde' : 'Noche';
};

/** What kind of day it was. A run outside the plan is left out: its kind is not known. */
function dayGroup(date: string, plan: PlanRow[], runs: ActivityRow[], gymDays: Set<string>): DayGroup | null {
  const session = plan.find((p) => p.date === date && p.status === 'done');
  if (session) return KIND_GROUP[session.kind];
  if (runs.some((r) => r.date === date)) return null;
  return gymDays.has(date) ? 'Gimnasio' : 'Descanso';
}

const median = (xs: number[]) => {
  const s = [...xs].sort((a, b) => a - b);
  return s[Math.floor(s.length / 2)]!;
};

export async function buildSleepTraining(db: D1Database, today: string): Promise<SleepTrainingView> {
  const from = addDays(today, -WINDOW_DAYS);
  const [days, activities, plan, gym] = await Promise.all([daysBetween(db, from, today), activitiesBetween(db, from, today), planBetween(db, from, today), gymBetween(db, from, today)]);
  const night = new Map<string, DayRow>(days.map((d) => [d.date, d]));
  const runs = activities.filter((a) => a.sport === 'run');
  const gymDays = new Set([...gym.map((g) => g.date), ...activities.filter((a) => a.sport === 'strength').map((a) => a.date)]);
  // The night after day D is stored on D + 1 (the morning it ends).
  const nextScore = (date: string) => night.get(addDays(date, 1))?.sleep_score ?? null;

  const points = days.filter((d) => d.sleep_score !== null && d.hrv_last_night !== null).map((d) => ({ date: d.date, score: d.sleep_score!, hrv: d.hrv_last_night! }));
  const byScore = compareGroups([
    { label: 'Noches de 80 o más', values: points.filter((p) => p.score >= GOOD_NIGHT).map((p) => p.hrv) },
    { label: 'Noches de menos de 80', values: points.filter((p) => p.score < GOOD_NIGHT).map((p) => p.hrv) },
  ]);

  const byDayValues = new Map<DayGroup, number[]>(DAY_GROUPS.map((g) => [g, []]));
  for (const d of days) {
    const score = nextScore(d.date);
    const group = dayGroup(d.date, plan, runs, gymDays);
    if (score !== null && group) byDayValues.get(group)!.push(score);
  }
  const trainings = [...runs, ...activities.filter((a) => a.sport === 'strength')];
  const firstStart = new Map<string, string>();
  for (const a of [...trainings].sort((x, y) => x.start_local.localeCompare(y.start_local))) if (!firstStart.has(a.date)) firstStart.set(a.date, a.start_local);
  const byHourValues = new Map<string, number[]>(HOUR_GROUPS.map((g) => [g, []]));
  for (const [date, start] of firstStart) {
    const score = nextScore(date);
    if (score !== null) byHourValues.get(hourGroup(start))!.push(score);
  }

  const easy = runs.filter((r) => plan.some((p) => p.activity_id === r.id && p.kind === 'easy') && r.avg_hr !== null && r.distance_m && r.duration_s);
  const pace = (r: ActivityRow) => r.duration_s! / (r.distance_m! / 1000);
  const usualPace = easy.length ? median(easy.map(pace)) : 0;
  const similar = easy.filter((r) => Math.abs(pace(r) - usualPace) <= usualPace * SIMILAR_PACE);
  const nightBefore = (r: ActivityRow) => night.get(r.date)?.sleep_score ?? null;
  const easyHr = compareGroups([
    { label: 'Después de dormir 80 o más', values: similar.filter((r) => (nightBefore(r) ?? -1) >= GOOD_NIGHT).map((r) => r.avg_hr!) },
    { label: 'Después de dormir menos de 80', values: similar.filter((r) => nightBefore(r) !== null && nightBefore(r)! < GOOD_NIGHT).map((r) => r.avg_hr!) },
  ]);

  return {
    hrv: { points, byScore },
    afterTraining: {
      byDay: compareGroups(DAY_GROUPS.map((label) => ({ label, values: byDayValues.get(label)! }))),
      byHour: compareGroups(HOUR_GROUPS.map((label) => ({ label, values: byHourValues.get(label)! }))),
    },
    inRuns: { easyHr },
  };
}
