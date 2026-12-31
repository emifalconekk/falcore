// The route of each street run, fetched once from Garmin after its heart rate is stored.
import { readTrack, type HrSample } from '@panel/core';
import type { ToolCaller } from './mcp-client';

const RUNS_PER_SYNC = 5;
// Enough points for a corner every 10 to 20 metres; readTrack drops the ones a straight line explains.
const POINTS = 600;

/** Returns how many runs got their answer. One that fails is tried again next sync, and its error shows in the log once the others are done. */
export async function syncRunTracks(db: D1Database, call: ToolCaller): Promise<number> {
  const pending = await db
    .prepare("SELECT id, hr_samples FROM activities WHERE sport = 'run' AND surface = 'street' AND laps IS NOT NULL AND id NOT IN (SELECT activity_id FROM run_tracks) ORDER BY date DESC LIMIT ?")
    .bind(RUNS_PER_SYNC).all<{ id: string; hr_samples: string | null }>();
  let done = 0;
  let failure: unknown = null;
  for (const { id, hr_samples } of pending.results) {
    try {
      // Not get_activity_details, which already brings the heart rate: it rounds the position to about 100 m.
      const details = await call<unknown>('garmin_api_get', { path: `/activity-service/activity/${id}/details`, params: { maxChartSize: 1, maxPolylineSize: POINTS }, detailed: true });
      const track = readTrack(details, hr_samples ? (JSON.parse(hr_samples) as HrSample[]) : []);
      await db.prepare('INSERT INTO run_tracks (activity_id, track) VALUES (?, ?)').bind(id, track && JSON.stringify(track)).run();
      done += 1;
    } catch (error) {
      failure ??= error;
    }
  }
  if (failure) throw failure;
  return done;
}
