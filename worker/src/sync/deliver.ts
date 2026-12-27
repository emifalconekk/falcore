import { forgetSubscription, keepNotice, subscriptionEndpoints, type Notice } from '../db/push';
import { pushTo, type VapidKeys } from './vapid';

const GONE = new Set([404, 410]);

/** Keeps the notice for the phones to read and wakes them; returns how many got it. */
export async function deliver(db: D1Database, keys: VapidKeys, notice: Notice, fetcher: typeof fetch = fetch): Promise<number> {
  await keepNotice(db, notice);
  let sent = 0;
  for (const endpoint of await subscriptionEndpoints(db)) {
    // One phone out of reach must not leave the others without the notice.
    const status = await pushTo(endpoint, keys, fetcher).catch(() => null);
    if (status === null) continue;
    if (GONE.has(status)) await forgetSubscription(db, endpoint);
    else if (status < 300) sent += 1;
  }
  return sent;
}
