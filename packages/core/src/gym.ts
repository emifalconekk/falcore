// Gym data read from openGym: weights and reps per set. The coach reads it; openGym owns progression.
export type GymSet = { w: number; r: number };
export type GymEntry = { id: string; sets: GymSet[] };
export type ExerciseSession = { date: string; sets: GymSet[] };

export function exerciseHistory(sessions: { date: string; entries: GymEntry[] }[], exerciseId: string, max: number): ExerciseSession[] {
  return sessions
    .flatMap((s) => s.entries.filter((e) => e.id === exerciseId).map((e) => ({ date: s.date, sets: e.sets })))
    .sort((a, b) => b.date.localeCompare(a.date))
    .slice(0, max);
}

const COACH_LINE = /^Coach \d{2}\/\d{2}:/;

/** The exercise note with the coach's proposal as its last line. Emilio's lines stay; an older proposal is replaced. */
export function withCoachNote(note: string, date: string, text: string): string {
  const own = note.split('\n').filter((line) => line.trim() && !COACH_LINE.test(line.trim()));
  return [...own, `Coach ${date.slice(8, 10)}/${date.slice(5, 7)}: ${text.trim()}`].join('\n');
}

// Above this many reps openGym does not estimate a 1RM: the formulas disagree too much.
const REP_CAP = 12;

/** Estimated one-rep max exactly as openGym shows it: Epley, one decimal, null when it cannot honestly answer. */
export function estimate1RM(w: number, r: number): number | null {
  if (!(w > 0) || !(r >= 1) || r > REP_CAP) return null;
  const est = r === 1 ? w : w * (1 + Math.round(r) / 30);
  return Math.round(est * 10) / 10;
}

export const bestOneRepMax = (sets: GymSet[]): number | null =>
  sets.reduce<number | null>((best, s) => {
    const est = estimate1RM(s.w, s.r);
    return est !== null && (best === null || est > best) ? est : best;
  }, null);

export const sessionVolume = (entries: GymEntry[]): number => entries.reduce((sum, e) => sum + e.sets.reduce((n, s) => n + s.w * s.r, 0), 0);

// openGym's body parts (from its exercise catalogue) in the panel's words.
const MUSCLE_GROUPS: Record<string, string> = {
  back: 'Espalda', chest: 'Pecho', shoulders: 'Hombros', 'upper arms': 'Brazos', 'lower arms': 'Antebrazos',
  'upper legs': 'Piernas', 'lower legs': 'Pantorrillas', waist: 'Abdomen', neck: 'Cuello', cardio: 'Cardio',
};

export const muscleGroup = (bodyPart: string | undefined): string => (bodyPart && MUSCLE_GROUPS[bodyPart]) || 'Sin grupo';

export type VolumeChange = { from: number; to: number; pct: number };

/** How a routine's volume changed from its first session to its last; null without two sessions to compare. */
export function volumeChange(sessions: { volume: number }[]): VolumeChange | null {
  const from = sessions[0]?.volume;
  const to = sessions.at(-1)?.volume;
  if (sessions.length < 2 || !from || to === undefined) return null;
  return { from, to, pct: Math.round(((to - from) / from) * 100) };
}

/** Sessions per week as you would say it: "2 veces por semana", "1 vez cada 2 semanas". */
export function frequencyWords(perWeek: number): string {
  if (perWeek <= 0) return 'Sin sesiones en 8 semanas';
  const every = Math.round(1 / perWeek);
  if (every >= 2) return `1 vez cada ${every} semanas`;
  const times = Math.round(perWeek);
  return times === 1 ? '1 vez por semana' : `${times} veces por semana`;
}
