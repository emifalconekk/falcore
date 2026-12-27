import { workSpeed, type PanelBlock } from '@panel/core';
import type { ActivityRow } from '../db/rows';

export type TreadmillSpeed = NonNullable<Extract<PanelBlock, { type: 'series' }>['treadmill']>;

/** The speed the athlete said or, without it, the one the plan asked for; null when neither is known. */
export async function treadmillSpeed(db: D1Database, run: ActivityRow): Promise<TreadmillSpeed | null> {
  if (run.treadmill_kmh) return { kmh: [run.treadmill_kmh, run.treadmill_kmh], from: 'athlete' };
  const detail = run.plan_detail === undefined
    ? await db.prepare('SELECT detail FROM plan_sessions WHERE activity_id = ?').bind(run.id).first<string>('detail')
    : run.plan_detail;
  const planned = detail ? workSpeed(JSON.parse(detail)) : null;
  return planned ? { kmh: planned, from: 'plan' } : null;
}

/** A run's pace in s/km. On a treadmill the watch runs slow, so it comes from the real speed, or there is none. */
export async function runPace(db: D1Database, run: ActivityRow): Promise<number | null> {
  if (run.sport !== 'run') return null;
  if (run.surface === 'treadmill') {
    const speed = await treadmillSpeed(db, run);
    return speed ? Math.round(3600 / ((speed.kmh[0] + speed.kmh[1]) / 2)) : null;
  }
  return run.duration_s && run.distance_m ? Math.round(run.duration_s / (run.distance_m / 1000)) : null;
}
