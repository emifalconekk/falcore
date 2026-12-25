import { afterAll, beforeAll, expect, it } from 'vitest';
import app from '../src/index';
import { createSession } from '../src/auth';
import { freshDb } from './helpers/db';
import { seedProfile } from './helpers/seed';

let ctx: Awaited<ReturnType<typeof freshDb>>;
let cookie = '';
const call = (path: string, method: string, headers: Record<string, string> = {}) =>
  app.request(`/api${path}`, { method, headers }, { DB: ctx.db, APP_VERSION: 'dev', TIMEZONE: 'America/Montevideo' });
const bearer = (token: string) => ({ Authorization: `Bearer ${token}` });

beforeAll(async () => {
  ctx = await freshDb();
  await seedProfile(ctx.db);
  cookie = `panel_session=${await createSession(ctx.db)}`;
});
afterAll(async () => { await ctx.dispose(); });

it('only a signed-in device gets a key for the widgets', async () => {
  expect((await call('/native/token', 'POST')).status).toBe(401);
  expect((await call('/native/token', 'POST', { Cookie: cookie })).status).toBe(200);
});

it('the key reads Today and nothing else, until disconnected', async () => {
  const { token } = (await (await call('/native/token', 'POST', { Cookie: cookie })).json()) as { token: string };
  expect((await call('/native/today', 'GET', bearer(token))).status).toBe(200);
  expect((await call('/goals', 'GET', bearer(token))).status).toBe(401);
  expect((await call('/native/token', 'POST', bearer(token))).status).toBe(401);
  await call('/native', 'DELETE', { Cookie: cookie });
  expect((await call('/native/today', 'GET', bearer(token))).status).toBe(401);
});

it('a key in use never runs out, and one that ran out stays out', async () => {
  const { token } = (await (await call('/native/token', 'POST', { Cookie: cookie })).json()) as { token: string };
  const expireAt = (iso: string) => ctx.db.prepare('UPDATE native_keys SET expires_at = ?').bind(iso).run();
  const tomorrow = new Date(Date.now() + 86_400_000).toISOString();
  await expireAt(tomorrow);
  expect((await call('/native/today', 'GET', bearer(token))).status).toBe(200);
  const row = await ctx.db.prepare('SELECT expires_at FROM native_keys').first<{ expires_at: string }>();
  expect(Date.parse(row!.expires_at)).toBeGreaterThan(Date.now() + 390 * 86_400_000);
  await expireAt('2020-01-01T00:00:00.000Z');
  expect((await call('/native/today', 'GET', bearer(token))).status).toBe(401);
});
