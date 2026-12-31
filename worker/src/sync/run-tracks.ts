// The route of each street run, fetched once from Garmin.
import { readTrack, TRACK_METRICS } from '@panel/core';
import type { ToolCaller } from './mcp-client';

const RUNS_PER_SYNC = 5;

/** Returns how many runs got their answer. One that fails is tried again next sync, and its error shows in the log once the others are done. */
export async function syncRunTracks(db: D1Database, call: ToolCaller): Promise<number> {
  const pending = await db
    .prepare("SELECT id FROM activities WHERE sport = 'run' AND surface = 'street' AND id NOT IN (SELECT activity_id FROM run_tracks) ORDER BY date DESC LIMIT ?")
    .bind(RUNS_PER_SYNC).all<{ id: string }>();
  let done = 0;
  let failure: unknown = null;
  for (const { id } of pending.results) {
    try {
      const track = readTrack(await call<unknown>('get_activity_details', { activityId: Number(id), metrics: TRACK_METRICS }));
      await db.prepare('INSERT INTO run_tracks (activity_id, track) VALUES (?, ?) ON CONFLICT DO NOTHING').bind(id, track && JSON.stringify(track)).run();
      done += 1;
    } catch (error) {
      failure ??= error;
    }
  }
  if (failure) throw failure;
  return done;
}
