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
