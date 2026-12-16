import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import app from '../src/index';
import { createSession } from '../src/auth';
import { keepNotice, subscriptionEndpoints } from '../src/db/push';
import { freshDb } from './helpers/db';

let ctx: Awaited<ReturnType<typeof freshDb>>;
let cookie = '';
const base = () => ({ DB: ctx.db, APP_VERSION: 'dev', TIMEZONE: 'America/Montevideo' });
const call = (path: string, init: RequestInit = {}, env: Record<string, unknown> = base()) =>
  app.request(`/api${path}`, { ...init, headers: { 'Content-Type': 'application/json', Cookie: cookie } }, env);

beforeAll(async () => {
  ctx = await freshDb();
  cookie = `panel_session=${await createSession(ctx.db)}`;
});
afterAll(async () => { await ctx.dispose(); });

describe('push routes', () => {
  it('gives the public key, or null when the server has none', async () => {
    expect(await (await call('/push/key')).json()).toEqual({ publicKey: null });
    expect(await (await call('/push/key', {}, { ...base(), VAPID_PUBLIC_KEY: 'BPUB' })).json()).toEqual({ publicKey: 'BPUB' });
  });

  it('keeps and forgets a phone', async () => {
    const sub = { endpoint: 'https://push.example/1', keys: { p256dh: 'p', auth: 'a' } };
    expect((await call('/push/subscription', { method: 'POST', body: JSON.stringify(sub) })).status).toBe(200);
    expect(await subscriptionEndpoints(ctx.db)).toEqual(['https://push.example/1']);
    expect((await call('/push/subscription', { method: 'POST', body: JSON.stringify({ endpoint: 'x' }) })).status).toBe(400);
    await call('/push/subscription', { method: 'DELETE', body: JSON.stringify({ endpoint: sub.endpoint }) });
    expect(await subscriptionEndpoints(ctx.db)).toEqual([]);
  });

  it('gives the phone the latest notice to show', async () => {
    expect((await call('/push/latest')).status).toBe(404);
    await keepNotice(ctx.db, { title: 'Mañana: frío', body: 'Frío de 6 a 9 h.', url: '/' });
    expect(await (await call('/push/latest')).json()).toEqual({ title: 'Mañana: frío', body: 'Frío de 6 a 9 h.', url: '/' });
  });
});
