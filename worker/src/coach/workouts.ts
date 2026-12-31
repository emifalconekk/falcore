// The coach's own runs: it picks the steps, the code checks them and shows them as a card.
import { parseWorkout, repeatsCooldown, stepsFor, type ChatAction } from '@panel/core';
import { dayForExtra, extraWarning } from '../db/extra-runs';
import { readProfile } from '../db/profile';
import { easyPaceNow } from '../views/shared';

export type WorkoutAction = Extract<ChatAction, { type: 'workout' }>;
type Proposal = { content: string; isError: boolean; action?: WorkoutAction };

export async function proposeWorkout(db: D1Database, input: Record<string, unknown>, today: string): Promise<Proposal> {
  const profile = await readProfile(db);
  const parsed = parseWorkout(input, profile.maxHr);
  if (!parsed.ok) return { content: parsed.reason, isError: true };
  const { workout } = parsed;
  if (repeatsCooldown(workout.main, profile.warmup.easyHr)) return { content: 'the last recovery already closes the session: end with the repeat', isError: true };
  const day = await dayForExtra(db, workout.date, today);
  if (!day.free) return { content: day.reason, isError: true };
  const [warning, easyPace] = await Promise.all([extraWarning(db, workout, today), easyPaceNow(db, profile, today)]);
  return {
    content: JSON.stringify({ card: 'shown under your reply', ...(warning && { warning }), ...(day.replaces && { replaces: day.replaces.title }) }),
    isError: false,
    action: { type: 'workout', title: workout.title, workout, steps: stepsFor(workout, workout.surface, profile.warmup, easyPace), state: 'pending' },
  };
}
