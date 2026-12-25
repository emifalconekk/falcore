// Web Push with VAPID (RFC 8292) and no payload, so no message encryption is needed.

import type { Env } from '../env';

export type VapidKeys = { publicKey: string; privateKey: string; subject: string };

/** Null until the server has the three secrets. */
export function vapidKeys(env: Env): VapidKeys | null {
  const { VAPID_PUBLIC_KEY: publicKey, VAPID_PRIVATE_KEY: privateKey, VAPID_SUBJECT: subject } = env;
  return publicKey && privateKey && subject ? { publicKey, privateKey, subject } : null;
}

const TTL_SECONDS = 12 * 3600;
const JWT_HOURS = 12;

const b64url = (bytes: Uint8Array) => btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const fromB64url = (s: string) => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));

/** The private key as a JWK: `d` is the private key, `x` and `y` come from the uncompressed public key. */
async function signingKey(keys: VapidKeys): Promise<CryptoKey> {
  const pub = fromB64url(keys.publicKey);
  const jwk: JsonWebKey = { kty: 'EC', crv: 'P-256', d: keys.privateKey, x: b64url(pub.slice(1, 33)), y: b64url(pub.slice(33, 65)), ext: true };
  return crypto.subtle.importKey('jwk', jwk, { name: 'ECDSA', namedCurve: 'P-256' }, false, ['sign']);
}

async function vapidJwt(endpoint: string, keys: VapidKeys): Promise<string> {
  const encode = (o: object) => b64url(new TextEncoder().encode(JSON.stringify(o)));
  const claims = { aud: new URL(endpoint).origin, exp: Math.floor(Date.now() / 1000) + JWT_HOURS * 3600, sub: keys.subject };
  const unsigned = `${encode({ typ: 'JWT', alg: 'ES256' })}.${encode(claims)}`;
  const signature = await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, await signingKey(keys), new TextEncoder().encode(unsigned));
  return `${unsigned}.${b64url(new Uint8Array(signature))}`;
}

/** Wakes one phone; returns the push service's status (404 or 410 mean the subscription is gone). */
export async function pushTo(endpoint: string, keys: VapidKeys, fetcher: typeof fetch = fetch): Promise<number> {
  const response = await fetcher(endpoint, {
    method: 'POST',
    headers: { Authorization: `vapid t=${await vapidJwt(endpoint, keys)}, k=${keys.publicKey}`, TTL: String(TTL_SECONDS), Urgency: 'normal', 'Content-Length': '0' },
  });
  return response.status;
}
