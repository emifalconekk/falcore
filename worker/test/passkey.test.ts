import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import app from '../src/index';
import { createSession } from '../src/auth';
import { softwareAuthenticator } from './helpers/authenticator';
import { freshDb } from './helpers/db';

const ORIGIN = 'https://panel.example';
let ctx: Awaited<ReturnType<typeof freshDb>>;
let cookie = '';
const call = (path: string, { method = 'POST', body, session = false }: { method?: string; body?: unknown; session?: boolean } = {}) =>
  app.request(`${ORIGIN}/api/auth/passkey${path}`, { method, headers: { 'Content-Type': 'application/json', ...(session && { Cookie: cookie }) }, ...(body !== undefined && { body: JSON.stringify(body) }) }, { DB: ctx.db, APP_VERSION: 'dev', TIMEZONE: 'America/Montevideo' });
const challengeOf = async (response: Response) => ((await response.json()) as { challenge: string }).challenge;

async function registered() {
  const phone = await softwareAuthenticator(ORIGIN);
  const challenge = await challengeOf(await call('/register/options', { session: true }));
  const response = await call('/register', { session: true, body: phone.register(challenge) });
  expect(response.status).toBe(200);
  return phone;
}

beforeAll(async () => {
  ctx = await freshDb();
  cookie = `panel_session=${await createSession(ctx.db)}`;
});
beforeEach(async () => { await ctx.db.batch([ctx.db.prepare('DELETE FROM credentials'), ctx.db.prepare('DELETE FROM passkey_challenges')]); });
afterAll(async () => { await ctx.dispose(); });

describe('passkey', () => {
  it('only a signed-in device can add, see or remove passkeys', async () => {
    expect((await call('/register/options')).status).toBe(401);
    expect((await call('/register', { body: {} })).status).toBe(401);
    expect((await call('', { method: 'GET' })).status).toBe(401);
    expect((await call('', { method: 'DELETE' })).status).toBe(401);
  });

  it('a registered passkey signs in with a session that opens the data routes', async () => {
    const phone = await registered();
    expect(await (await call('', { method: 'GET', session: true })).json()).toEqual({ registered: true });
    const response = await call('/login', { body: await phone.signIn(await challengeOf(await call('/login/options'))) });
    expect(response.status).toBe(200);
    const session = response.headers.get('set-cookie')!.split(';')[0]!;
    expect((await app.request('/api/goals', { headers: { Cookie: session } }, { DB: ctx.db, APP_VERSION: 'dev', TIMEZONE: 'America/Montevideo' })).status).toBe(200);
  });

  it('the sign-in screen knows whether to offer it', async () => {
    const me = async () => (await app.request('/api/auth/me', {}, { DB: ctx.db, APP_VERSION: 'dev', TIMEZONE: 'America/Montevideo' })).json();
    expect(await me()).toEqual({ signedIn: false, passkey: false });
    await registered();
    expect(await me()).toEqual({ signedIn: false, passkey: true });
  });

  it('a challenge works once', async () => {
    const phone = await registered();
    const challenge = await challengeOf(await call('/login/options'));
    expect((await call('/login', { body: await phone.signIn(challenge) })).status).toBe(200);
    expect((await call('/login', { body: await phone.signIn(challenge) })).status).toBe(401);
  });

  it('a registration challenge does not sign in', async () => {
    const phone = await registered();
    const challenge = await challengeOf(await call('/register/options', { session: true }));
    expect((await call('/login', { body: await phone.signIn(challenge) })).status).toBe(401);
  });

  it('rejects an expired challenge, another site, no Face ID, an unknown key and garbage', async () => {
    const phone = await registered();
    const expired = await challengeOf(await call('/login/options'));
    await ctx.db.prepare("UPDATE passkey_challenges SET expires_at = '2020-01-01T00:00:00.000Z'").run();
    expect((await call('/login', { body: await phone.signIn(expired) })).status).toBe(401);
    expect((await call('/login', { body: await phone.signIn(await challengeOf(await call('/login/options')), { from: 'https://evil.example' }) })).status).toBe(401);
    expect((await call('/login', { body: await phone.signIn(await challengeOf(await call('/login/options')), { flags: 0x01 }) })).status).toBe(401);
    const stranger = await softwareAuthenticator(ORIGIN);
    expect((await call('/login', { body: await stranger.signIn(await challengeOf(await call('/login/options'))) })).status).toBe(401);
    expect((await call('/login', { body: { id: 'x' } })).status).toBe(401);
    expect((await call('/login')).status).toBe(401);
  });

  it('a removed passkey no longer signs in', async () => {
    const phone = await registered();
    expect((await call('', { method: 'DELETE', session: true })).status).toBe(200);
    expect((await call('/login', { body: await phone.signIn(await challengeOf(await call('/login/options'))) })).status).toBe(401);
  });
});
