import type { VapidKeys } from '../../src/sync/vapid';

const b64url = (bytes: ArrayBuffer) => btoa(String.fromCharCode(...new Uint8Array(bytes))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');

/** A fresh VAPID pair, so signing runs for real. */
export async function pushKeys(): Promise<VapidKeys> {
  const pair = (await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify'])) as CryptoKeyPair;
  const jwk = (await crypto.subtle.exportKey('jwk', pair.privateKey)) as JsonWebKey;
  return { publicKey: b64url(await crypto.subtle.exportKey('raw', pair.publicKey)), privateKey: jwk.d!, subject: 'https://panel.example' };
}
