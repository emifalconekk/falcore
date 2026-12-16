import { SLEEP_GOAL_KINDS, type SleepGoal } from '@panel/core';

/** In the order the kinds are listed, so screens show them the same way every time. */
export async function sleepGoals(db: D1Database): Promise<SleepGoal[]> {
  const { results } = await db.prepare('SELECT kind, target FROM sleep_goals').all<{ kind: SleepGoal['kind']; target: string }>();
  return results
    .map((r) => ({ kind: r.kind, target: JSON.parse(r.target) as string | number }))
    .sort((a, b) => SLEEP_GOAL_KINDS.indexOf(a.kind) - SLEEP_GOAL_KINDS.indexOf(b.kind));
}
