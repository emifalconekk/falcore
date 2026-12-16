import { minutesAbove, segmentsOf, type Lap, type RunDetailFacts, type HrSample, type RunSegment } from '@panel/core';
import { readProfile } from './profile';
import type { ActivityRow } from './rows';

export type RunDetail = { run: ActivityRow; segments: RunSegment[]; samples: HrSample[] };

/** A run with its laps and heart rate; null when the run is unknown or its detail was never fetched. */
export async function readRunDetail(db: D1Database, id: string): Promise<RunDetail | null> {
  const run = await db.prepare('SELECT * FROM activities WHERE id = ?').bind(id).first<ActivityRow>();
  if (!run?.laps) return null;
  return { run, segments: segmentsOf(JSON.parse(run.laps) as Lap[]), samples: run.hr_samples ? (JSON.parse(run.hr_samples) as HrSample[]) : [] };
}

/** What the analysis template looks at; undefined without detail, so the template stays as it was. */
export async function runDetailFacts(db: D1Database, id: string): Promise<RunDetailFacts | undefined> {
  const [detail, profile] = await Promise.all([readRunDetail(db, id), readProfile(db)]);
  if (!detail) return undefined;
  return { surface: detail.run.surface, minutesAboveCeiling: minutesAbove(detail.samples, profile.easyHr[1]) };
}
