import type { AuthenticatorTransport, WebAuthnCredential } from '@simplewebauthn/server';

export type ChallengePurpose = 'register' | 'login';
const CHALLENGE_MS = 5 * 60_000;

const toText = (bytes: Uint8Array) => btoa(String.fromCharCode(...bytes));
const toBytes = (text: string) => Uint8Array.from(atob(text), (c) => c.charCodeAt(0));

export async function keepChallenge(db: D1Database, challenge: string, purpose: ChallengePurpose): Promise<void> {
  const now = Date.now();
  await db.batch([
    db.prepare('DELETE FROM passkey_challenges WHERE expires_at <= ?').bind(new Date(now).toISOString()),
    db.prepare('INSERT INTO passkey_challenges (challenge, purpose, expires_at) VALUES (?, ?, ?)').bind(challenge, purpose, new Date(now + CHALLENGE_MS).toISOString()),
  ]);
}

/** True once, and only before it expires. */
export async function spendChallenge(db: D1Database, challenge: string, purpose: ChallengePurpose): Promise<boolean> {
  const row = await db.prepare('DELETE FROM passkey_challenges WHERE challenge = ? AND purpose = ? RETURNING expires_at').bind(challenge, purpose).first<{ expires_at: string }>();
  return row !== null && row.expires_at > new Date().toISOString();
}

export async function passkeys(db: D1Database): Promise<WebAuthnCredential[]> {
  const { results } = await db.prepare('SELECT id, public_key, counter, transports FROM credentials').all<{ id: string; public_key: string; counter: number; transports: string | null }>();
  return results.map((r) => ({
    id: r.id, publicKey: toBytes(r.public_key), counter: r.counter,
    ...(r.transports && { transports: JSON.parse(r.transports) as AuthenticatorTransport[] }),
  }));
}

export async function savePasskey(db: D1Database, { id, publicKey, counter, transports }: WebAuthnCredential): Promise<void> {
  await db.prepare('INSERT INTO credentials (id, public_key, counter, transports, created_at) VALUES (?, ?, ?, ?, ?)')
    .bind(id, toText(publicKey), counter, transports ? JSON.stringify(transports) : null, new Date().toISOString()).run();
}

export async function countPasskeyUse(db: D1Database, id: string, counter: number): Promise<void> {
  await db.prepare('UPDATE credentials SET counter = ? WHERE id = ?').bind(counter, id).run();
}

export async function removePasskeys(db: D1Database): Promise<void> {
  await db.prepare('DELETE FROM credentials').run();
}
