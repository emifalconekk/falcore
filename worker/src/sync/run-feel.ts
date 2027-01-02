// How each run felt and its effort, as logged on the watch. Garmin only sends them in the detail of each run.
import { addDays, feelFromGarmin, rpeFromGarmin } from '@panel/core';
import type { ToolCaller } from './mcp-client';

const RUNS_PER_SYNC = 5;
/** Both can be corrected in Garmin Connect, so a run is read again during the days after it. */
const CORRECTION_DAYS = 2;

type GarminFeel = { summaryDTO?: { directWorkoutFeel?: number; directWorkoutRpe?: number } };

/** Returns how many runs were read. One that fails is tried again next sync, and its error shows in the log once the others are done. */
export async function syncRunFeel(db: D1Database, call: ToolCaller, today: string): Promise<number> {
  const pending = await db
    .prepare("SELECT id FROM activities WHERE sport = 'run' AND (feel_read IS NULL OR date >= ?) ORDER BY start_local DESC LIMIT ?")
    .bind(addDays(today, -CORRECTION_DAYS), RUNS_PER_SYNC).all<{ id: string }>();
  let done = 0;
  let failure: unknown = null;
  for (const { id } of pending.results) {
    try {
      const { summaryDTO } = await call<GarminFeel>('get_activity', { activityId: Number(id) });
      if (!summaryDTO) throw new Error(`get_activity: no summary for ${id}`);
      await db.prepare('UPDATE activities SET feel = ?, rpe = ?, feel_read = 1 WHERE id = ?')
        .bind(feelFromGarmin(summaryDTO.directWorkoutFeel), rpeFromGarmin(summaryDTO.directWorkoutRpe), id).run();
      done += 1;
    } catch (error) {
      failure ??= error;
    }
  }
  if (failure) throw failure;
  return done;
}
