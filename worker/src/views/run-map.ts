// The map of the runs. Routes show where someone lives: they are only for the signed-in app, never for the widgets or the coach.
import { unpackTrack, type MapRun, type RunMapView } from '@panel/core';
import type { ActivityRow } from '../db/rows';

type Row = Pick<ActivityRow, 'id' | 'date' | 'name' | 'surface' | 'distance_m' | 'duration_s' | 'avg_hr' | 'elevation_gain'> & { asked: string | null; track: string | null };

function startOf(track: string | null): MapRun['at'] {
  if (!track) return null;
  const { lat, lon } = unpackTrack((JSON.parse(track) as number[]).slice(0, 4))[0]!;
  return [lat, lon];
}

export async function buildRunMap(db: D1Database, today: string): Promise<RunMapView> {
  const { results } = await db
    .prepare("SELECT a.id, a.date, a.name, a.surface, a.distance_m, a.duration_s, a.avg_hr, a.elevation_gain, t.activity_id AS asked, t.track FROM activities a LEFT JOIN run_tracks t ON t.activity_id = a.id WHERE a.sport = 'run' ORDER BY a.date DESC, a.start_local DESC")
    .all<Row>();
  return {
    today,
    runs: results.map((r) => ({
      id: r.id, date: r.date, name: r.name, surface: r.surface, km: (r.distance_m ?? 0) / 1000, seconds: r.duration_s ?? 0,
      avgHr: r.avg_hr, gain: r.elevation_gain, at: startOf(r.track),
    })),
    pending: results.filter((r) => r.surface === 'street' && r.asked === null).length,
  };
}

/** Every route by run id, as `unpackTrack` reads it. */
export async function runTracks(db: D1Database): Promise<Record<string, number[]>> {
  const { results } = await db.prepare('SELECT activity_id, track FROM run_tracks WHERE track IS NOT NULL').all<{ activity_id: string; track: string }>();
  return Object.fromEntries(results.map((r) => [r.activity_id, JSON.parse(r.track) as number[]]));
}
