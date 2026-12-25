import { randomToken, sha256 } from '../secrets';

export type NativeKeyKind = 'code' | 'token';
const LIFE_MS: Record<NativeKeyKind, number> = { code: 5 * 60_000, token: 400 * 86_400_000 };

/** Makes a key and returns it in the clear, the only time it is visible. */
export async function createNativeKey(db: D1Database, kind: NativeKeyKind): Promise<string> {
  const key = randomToken();
  const expires = new Date(Date.now() + LIFE_MS[kind]).toISOString();
  await db.batch([
    db.prepare('DELETE FROM native_keys WHERE expires_at <= ?').bind(new Date().toISOString()),
    db.prepare('INSERT INTO native_keys (hash, kind, expires_at) VALUES (?, ?, ?)').bind(await sha256(key), kind, expires),
  ]);
  return key;
}

/** Uses up a pairing code: true only the first time, and only before it expires. */
export async function spendCode(db: D1Database, code: string): Promise<boolean> {
  const row = await db.prepare("DELETE FROM native_keys WHERE hash = ? AND kind = 'code' RETURNING expires_at").bind(await sha256(code)).first<{ expires_at: string }>();
  return row !== null && row.expires_at > new Date().toISOString();
}

/** A token in use renews itself, at most once a day, so the widgets never have to be connected again. */
export async function validNativeToken(db: D1Database, token: string): Promise<boolean> {
  const hash = await sha256(token);
  const row = await db.prepare("SELECT expires_at FROM native_keys WHERE hash = ? AND kind = 'token' AND expires_at > ?").bind(hash, new Date().toISOString()).first<{ expires_at: string }>();
  if (!row) return false;
  if (Date.parse(row.expires_at) < Date.now() + LIFE_MS.token - 86_400_000) {
    await db.prepare('UPDATE native_keys SET expires_at = ? WHERE hash = ?').bind(new Date(Date.now() + LIFE_MS.token).toISOString(), hash).run();
  }
  return true;
}

export async function nativeConnected(db: D1Database): Promise<boolean> {
  return (await db.prepare("SELECT 1 FROM native_keys WHERE kind = 'token' AND expires_at > ? LIMIT 1").bind(new Date().toISOString()).first()) !== null;
}

export async function disconnectNative(db: D1Database): Promise<void> {
  await db.prepare('DELETE FROM native_keys').run();
}
