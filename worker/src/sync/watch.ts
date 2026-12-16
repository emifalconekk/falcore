import { stepsFor, watchName, watchSteps, type Surface } from '@panel/core';
import type { Profile } from '../db/profile';
import type { PlanRow } from '../db/rows';
import type { ToolCaller } from './mcp-client';

/** Creates the workout in Garmin's library and puts it on that day; the watch picks it up on its next sync. */
export async function sendToWatch(call: ToolCaller, row: PlanRow, profile: Profile, surface: Surface): Promise<number> {
  const session = { date: row.date, kind: row.kind, title: row.title, main: JSON.parse(row.detail) };
  const created = await call<{ workoutId?: number; id?: number }>('create_workout', {
    name: watchName(session, surface),
    sport: 'running',
    steps: watchSteps(stepsFor(session, surface, profile.warmup), { floors: profile.zoneFloors, maxHr: profile.maxHr }),
  });
  const workoutId = created.workoutId ?? created.id;
  if (typeof workoutId !== 'number') throw new Error('Garmin did not return a workout id');
  await call('schedule_workout', { workoutId, date: row.date });
  return workoutId;
}

/** The version that went to the watch, to compare with the session as it is now. */
export function watchSent(row: Pick<PlanRow, 'date' | 'detail'>, surface: Surface): string {
  return JSON.stringify({ surface, date: row.date, detail: row.detail });
}

/** Sends the session and drops the one sent before, so the watch never has two. */
export async function replaceOnWatch(db: D1Database, call: ToolCaller, row: PlanRow, profile: Profile, surface: Surface): Promise<number> {
  if (row.watch_workout_id) {
    // Already deleted by hand in Garmin Connect: nothing left to replace.
    await call('delete_workout', { workoutId: row.watch_workout_id }).catch(() => undefined);
  }
  const workoutId = await sendToWatch(call, row, profile, surface);
  await db.prepare('UPDATE plan_sessions SET watch_workout_id = ?, watch_sent = ? WHERE id = ?').bind(workoutId, watchSent(row, surface), row.id).run();
  return workoutId;
}
