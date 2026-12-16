import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import app from '../src/index';
import { createSession } from '../src/auth';
import { buildSleep } from '../src/views/sleep';
import { freshDb } from './helpers/db';
import { day, seedDays, seedGoal, seedProfile } from './helpers/seed';

let ctx: Awaited<ReturnType<typeof freshDb>>;
let env: Record<string, unknown>;
let cookie = '';

const call = (path: string, init: RequestInit = {}) =>
  app.request(`/api${path}`, { ...init, headers: { 'Content-Type': 'application/json', Cookie: cookie, ...(init.headers ?? {}) } }, env);
const put = (body: unknown) => ({ method: 'PUT', body: JSON.stringify(body) });

beforeAll(async () => {
  ctx = await freshDb();
  env = { DB: ctx.db, APP_VERSION: 'dev', TIMEZONE: 'America/Montevideo' };
  await seedProfile(ctx.db);
  cookie = `panel_session=${await createSession(ctx.db)}`;
});
afterAll(async () => { await ctx.dispose(); });

describe('sleep goals', () => {
  it('sets, changes and deletes one goal per kind', async () => {
    expect((await call('/sleep-goals/wake', put({ target: '08:00' }))).status).toBe(200);
    expect((await call('/sleep-goals/wake', put({ target: '07:30' }))).status).toBe(200);
    expect((await call('/sleep-goals/hours', put({ target: 7.5 }))).status).toBe(200);
    expect(await (await call('/sleep-goals')).json()).toEqual([{ kind: 'wake', target: '07:30' }, { kind: 'hours', target: 7.5 }]);
    expect((await call('/sleep-goals/hours', { method: 'DELETE' })).status).toBe(200);
    expect((await call('/sleep-goals/hours', { method: 'DELETE' })).status).toBe(404);
  });

  it.each([['wake', { target: '25:00' }], ['score', { target: 120 }], ['naps', { target: 1 }]])('rejects %s %j', async (kind, body) => {
    expect((await call(`/sleep-goals/${kind}`, put(body))).status).toBe(400);
  });

  it('race goals no longer take a wake time', async () => {
    expect((await call('/goals', { method: 'POST', body: JSON.stringify({ kind: 'wake', wakeTime: '08:00' }) })).status).toBe(400);
  });

  it('shows each goal with the last nights in the Sleep view', async () => {
    await seedDays(ctx.db, [
      day('2030-03-05', { sleep_seconds: 7 * 3600, sleep_start: '2030-03-05T00:10:00', sleep_end: '2030-03-05T07:20:00', sleep_score: 80 }),
      day('2030-03-06', { sleep_seconds: 6 * 3600, sleep_start: '2030-03-06T01:30:00', sleep_end: '2030-03-06T07:40:00', sleep_score: 70 }),
    ]);
    const { goals } = await buildSleep(ctx.db, '2030-03-06');
    expect(goals).toHaveLength(1);
    expect(goals[0]).toMatchObject({ kind: 'wake', target: '07:30', progress: { met: 1, nights: 2, streak: 0 } });
  });
});

describe('moving the wake goal to sleep', () => {
  it('turns a wake race-goal row into a sleep goal', async () => {
    const fresh = await freshDb();
    await seedGoal(fresh.db, { kind: 'wake', wake_time: '08:00' });
    await seedGoal(fresh.db, { kind: 'race', distance_m: 5000, target_s: 1200, date: '2030-06-01', surface: 'street' });
    // Run the migration again, now that there is a wake goal to move.
    const sql = readFileSync(join(import.meta.dirname, '../migrations/0003_sleep_goals.sql'), 'utf8');
    for (const statement of sql.split(';').map((s) => s.replace(/--.*$/gm, '').trim()).filter(Boolean)) await fresh.db.prepare(statement).run();
    expect((await fresh.db.prepare('SELECT kind, target FROM sleep_goals').all()).results).toEqual([{ kind: 'wake', target: '"08:00"' }]);
    expect((await fresh.db.prepare('SELECT kind FROM goals').all()).results).toEqual([{ kind: 'race' }]);
    await fresh.dispose();
  });
});
