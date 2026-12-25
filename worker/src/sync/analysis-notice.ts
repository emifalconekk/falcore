import { claimNotice } from '../db/push';
import { deliver } from './deliver';
import type { VapidKeys } from './vapid';

const WAITING = 'analysis-wait';

/** Someone left while their analysis was being written and wants to know when it is ready. */
export async function waitForAnalysis(db: D1Database, activityId: string): Promise<void> {
  await claimNotice(db, WAITING, activityId);
}

/** Tells whoever left that the analysis is ready; false when nobody is waiting. */
export async function analysisNotice(db: D1Database, keys: VapidKeys, activityId: string, threadId: string, fetcher: typeof fetch = fetch): Promise<boolean> {
  const { meta } = await db.prepare('DELETE FROM notices_sent WHERE kind = ? AND date = ?').bind(WAITING, activityId).run();
  if (!meta.changes) return false;
  await deliver(db, keys, { title: 'Tu análisis está listo', body: 'Tocá para leerlo y charlarlo con el coach.', url: `/chat/${threadId}` }, fetcher);
  return true;
}
