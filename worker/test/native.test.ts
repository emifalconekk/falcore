import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import app from '../src/index';
import { createSession } from '../src/auth';
import { freshDb } from './helpers/db';
import { seedProfile } from './helpers/seed';

let ctx: Awaited<ReturnType<typeof freshDb>>;
let cookie = '';
const env = () => ({ DB: ctx.db, APP_VERSION: 'dev', TIMEZONE: 'America/Montevideo' });
const call = (path: string, init: RequestInit = {}) => app.request(`/api${path}`, init, env());
const json = (body: unknown): RequestInit => ({ method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
const signedIn = (method: string): RequestInit => ({ method, headers: { Cookie: cookie } });
const bearer = (token: string, method = 'GET'): RequestInit => ({ method, headers: { Authorization: `Bearer ${token}` } });

async function newCode(): Promise<string> {
  return ((await (await call('/native/code', signedIn('POST'))).json()) as { code: string }).code;
}
async function pairedToken(): Promise<string> {
  return ((await (await call('/native/pair', json({ code: await newCode() }))).json()) as { token: string }).token;
}

beforeAll(async () => {
  ctx = await freshDb();
  await seedProfile(ctx.db);
  cookie = `panel_session=${await createSession(ctx.db)}`;
});
beforeEach(async () => { await ctx.db.prepare('DELETE FROM native_keys').run(); });
afterAll(async () => { await ctx.dispose(); });

describe('native app access', () => {
  it('only a signed-in device can make a pairing code', async () => {
    expect((await call('/native/code', { method: 'POST' })).status).toBe(401);
    expect(await newCode()).toMatch(/^[0-9a-f]{64}$/);
  });

  it('a code pairs one app, once', async () => {
    const code = await newCode();
    const first = await call('/native/pair', json({ code }));
    expect(first.status).toBe(200);
    expect(await first.json()).toEqual({ token: expect.stringMatching(/^[0-9a-f]{64}$/) });
    expect((await call('/native/pair', json({ code }))).status).toBe(401);
  });

  it('an expired, wrong or missing code does not pair', async () => {
    const code = await newCode();
    await ctx.db.prepare("UPDATE native_keys SET expires_at = '2020-01-01T00:00:00.000Z'").run();
    expect((await call('/native/pair', json({ code }))).status).toBe(401);
    expect((await call('/native/pair', json({ code: 'nope' }))).status).toBe(401);
    expect((await call('/native/pair', { method: 'POST' })).status).toBe(401);
  });

  it('the token reads Today and nothing else', async () => {
    const token = await pairedToken();
    const today = await call('/native/today', bearer(token));
    expect(today.status).toBe(200);
    expect(await today.json()).toHaveProperty('widgets');
    expect((await call('/goals', bearer(token))).status).toBe(401);
    expect((await call('/native/code', bearer(token, 'POST'))).status).toBe(401);
  });

  it('a pairing code is not a token, and neither is a session', async () => {
    expect((await call('/native/today', bearer(await newCode()))).status).toBe(401);
    expect((await call('/native/today', signedIn('GET'))).status).toBe(401);
    expect((await call('/native/today')).status).toBe(401);
  });

  it('says whether an app is connected, and disconnecting stops its token', async () => {
    expect(await (await call('/native', signedIn('GET'))).json()).toEqual({ connected: false });
    const token = await pairedToken();
    expect(await (await call('/native', signedIn('GET'))).json()).toEqual({ connected: true });
    expect((await call('/native', signedIn('DELETE'))).status).toBe(200);
    expect((await call('/native/today', bearer(token))).status).toBe(401);
  });

  it('stores only hashes', async () => {
    const token = await pairedToken();
    const { results } = await ctx.db.prepare('SELECT * FROM native_keys').all();
    expect(JSON.stringify(results)).not.toContain(token);
  });
});
