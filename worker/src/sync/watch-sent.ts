import type { Surface } from '@panel/core';
import type { PlanRow } from '../db/rows';

/** The version that went to the watch, to compare with the session as it is now. */
export function watchSent(row: Pick<PlanRow, 'date' | 'detail'>, surface: Surface): string {
  return JSON.stringify({ surface, date: row.date, detail: row.detail });
}
