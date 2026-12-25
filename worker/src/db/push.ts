import { readSetting, writeSetting } from './profile';

export type PushSubscriptionJson = { endpoint: string; keys: { p256dh: string; auth: string } };
export type Notice = { title: string; body: string; url: string };

export async function saveSubscription(db: D1Database, s: PushSubscriptionJson): Promise<void> {
  await db.prepare('INSERT INTO push_subscriptions (endpoint, p256dh, auth, created_at) VALUES (?, ?, ?, ?) ON CONFLICT(endpoint) DO UPDATE SET p256dh = excluded.p256dh, auth = excluded.auth')
    .bind(s.endpoint, s.keys.p256dh, s.keys.auth, new Date().toISOString()).run();
}

export async function forgetSubscription(db: D1Database, endpoint: string): Promise<void> {
  await db.prepare('DELETE FROM push_subscriptions WHERE endpoint = ?').bind(endpoint).run();
}

export async function subscriptionEndpoints(db: D1Database): Promise<string[]> {
  return (await db.prepare('SELECT endpoint FROM push_subscriptions').all<{ endpoint: string }>()).results.map((r) => r.endpoint);
}

/** Marks a notice as sent; false if it already went out that day. */
export async function claimNotice(db: D1Database, kind: string, date: string): Promise<boolean> {
  const result = await db.prepare('INSERT OR IGNORE INTO notices_sent (kind, date) VALUES (?, ?)').bind(kind, date).run();
  return result.meta.changes > 0;
}

/** Whether a notice of this kind went out from that day on. */
export async function noticeSentSince(db: D1Database, kind: string, date: string): Promise<boolean> {
  return (await db.prepare('SELECT 1 FROM notices_sent WHERE kind = ? AND date >= ? LIMIT 1').bind(kind, date).first()) !== null;
}

// The push carries no payload (no encryption needed): the phone asks for the latest notice when it arrives.
export const latestNotice = (db: D1Database) => readSetting<Notice>(db, 'latest_notice');
export const keepNotice = (db: D1Database, notice: Notice) => writeSetting(db, 'latest_notice', notice);
