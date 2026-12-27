// Laps and heart rate of each run, fetched once from Garmin after the run itself is stored.
import { readSamples, type Lap } from '@panel/core';
import type { ToolCaller } from './mcp-client';

// A few runs per sync keeps each sync short; older runs catch up over the next ones.
const RUNS_PER_SYNC = 5;

type GarminLap = Lap & Record<string, unknown>;

const keptLap = (l: GarminLap): Lap => ({ intensityType: l.intensityType, wktStepIndex: l.wktStepIndex, duration: l.duration, distance: l.distance, averageHR: l.averageHR, maxHR: l.maxHR });

/** Returns how many runs got their detail. One that fails is tried again next sync, and its error shows in the log once the others are done. */
export async function syncRunDetail(db: D1Database, call: ToolCaller): Promise<number> {
  const pending = await db.prepare("SELECT id FROM activities WHERE sport = 'run' AND laps IS NULL ORDER BY date DESC LIMIT ?").bind(RUNS_PER_SYNC).all<{ id: string }>();
  let done = 0;
  let failure: unknown = null;
  for (const { id } of pending.results) {
    const activityId = Number(id);
    try {
      const [splits, details] = await Promise.all([
        call<{ lapDTOs?: GarminLap[] }>('get_activity_splits', { activityId, detailed: true }),
        call<unknown>('get_activity_details', { activityId }).catch(() => null),
      ]);
      const laps = (splits.lapDTOs ?? []).map(keptLap);
      await db.prepare('UPDATE activities SET laps = ?, hr_samples = ? WHERE id = ?').bind(JSON.stringify(laps), JSON.stringify(readSamples(details)), id).run();
      done += 1;
    } catch (error) {
      failure ??= error;
    }
  }
  if (failure) throw failure;
  return done;
}
