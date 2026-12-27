import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import app from '../src/index';
import { createSession } from '../src/auth';
import { freshDb } from './helpers/db';
import { day, run, seedActivities, seedDays, seedPlan, seedProfile } from './helpers/seed';

let ctx: Awaited<ReturnType<typeof freshDb>>;
let env: Record<string, unknown>;
let cookie = '';

const call = (path: string, init: RequestInit = {}) =>
  app.request(`/api${path}`, { ...init, headers: { 'Content-Type': 'application/json', Cookie: cookie, ...(init.headers ?? {}) } }, env);
const json = (body: unknown, method = 'POST') => ({ method, body: JSON.stringify(body) });

beforeAll(async () => {
  ctx = await freshDb();
  env = { DB: ctx.db, APP_VERSION: 'dev', TIMEZONE: 'America/Montevideo', WEIGHT_TOKEN: 'w-test' };
  await seedProfile(ctx.db);
  cookie = `panel_session=${await createSession(ctx.db)}`;
});
afterAll(async () => { await ctx.dispose(); });

describe('goals', () => {
  it('creates, lists with the VDOT needed, and deletes a race goal', async () => {
    const created = await call('/goals', json({ kind: 'race', distanceM: 5000, targetSec: 1200, date: '2031-05-01', surface: 'street' }));
    expect(created.status).toBe(201);
    const { id } = (await created.json()) as { id: number };
    const list = (await (await call('/goals')).json()) as { id: number; label: string; vdotNeeded: number }[];
    expect(list.find((g) => g.id === id)).toMatchObject({ label: '5K < 20:00' });
    expect((await call(`/goals/${id}`, { method: 'DELETE' })).status).toBe(200);
    expect((await call(`/goals/${id}`, { method: 'DELETE' })).status).toBe(404);
  });

  it.each([
    { kind: 'race', distanceM: 800, targetSec: 120, date: '2031-01-01', surface: 'street' },
    { kind: 'race', distanceM: 5000, targetSec: 1200, date: 'mañana', surface: 'street' },
    { kind: 'wake', wakeTime: '25:00' },
    { kind: 'other' },
  ])('rejects an invalid goal %#', async (goal) => {
    expect((await call('/goals', json(goal))).status).toBe(400);
  });
});

describe('memory', () => {
  it('adds, edits and deletes an entry', async () => {
    const res = await call('/memory', json({ category: 'Salud', text: 'Tomo melatonina' }));
    const item = (await res.json()) as { id: number; source: string };
    expect(item.source).toBe('emilio');
    const edited = await call(`/memory/${item.id}`, json({ text: 'Tomo melatonina a las 23' }, 'PUT'));
    expect(((await edited.json()) as { text: string }).text).toBe('Tomo melatonina a las 23');
    expect((await call(`/memory/${item.id}`, { method: 'DELETE' })).status).toBe(200);
  });

  it('rejects empty or huge text', async () => {
    expect((await call('/memory', json({ category: 'X', text: '  ' }))).status).toBe(400);
    expect((await call('/memory', json({ category: 'X', text: 'a'.repeat(501) }))).status).toBe(400);
  });
});

describe('weight', () => {
  it('needs the Shortcut token', async () => {
    expect((await call('/weight', json({ kg: 80 }))).status).toBe(401);
  });

  it('accepts a comma decimal and rejects nonsense', async () => {
    const auth = { headers: { Authorization: 'Bearer w-test' } };
    const ok = await call('/weight', { ...json({ kg: '78,4', date: '2030-03-01' }), ...auth });
    expect(await ok.json()).toEqual({ ok: true, date: '2030-03-01', kg: 78.4 });
    expect((await call('/weight', { ...json({ kg: 7 }), ...auth })).status).toBe(400);
    expect((await call('/weight', { ...json({ kg: 'abc' }), ...auth })).status).toBe(400);
  });
});

describe('calendar', () => {
  it('validates the range', async () => {
    expect((await call('/calendar?from=2030-03-10&to=2030-03-01')).status).toBe(400);
    expect((await call('/calendar?from=2030-01-01&to=2030-06-01')).status).toBe(400);
    expect((await call('/calendar?from=x&to=y')).status).toBe(400);
  });

  it('returns each day with planned run, gym and what was done', async () => {
    await seedPlan(ctx.db, [{ id: 'c1', date: '2030-03-06', kind: 'quality', title: 'Series', main: [] }]);
    await seedActivities(ctx.db, [run('r1', '2030-03-06')]);
    const days = (await (await call('/calendar?from=2030-03-04&to=2030-03-10')).json()) as { date: string; run: unknown; gym: string | null; done: { runs: unknown[] } }[];
    expect(days).toHaveLength(7);
    expect(days[0]).toMatchObject({ date: '2030-03-04', gym: 'Pierna', run: null });
    expect(days[2]!.run).toMatchObject({ title: 'Series' });
    expect(days[2]!.done.runs).toHaveLength(1);
  });
});

describe('moving a run', () => {
  it('applies the rules and answers 409 with the reason', async () => {
    const future = '2099-03-02'; // Monday, leg day in the test profile
    await seedPlan(ctx.db, [
      { id: 'm-q', date: '2099-03-04', kind: 'quality', title: 'Calidad', main: [] },
      { id: 'm-l', date: '2099-03-07', kind: 'long', title: 'Larga', main: [] },
    ]);
    const refused = await call('/plan/sessions/m-q/date', json({ date: '2099-03-03' }, 'PUT'));
    expect(refused.status).toBe(409);
    expect(await refused.json()).toMatchObject({ reason: 'Choca con el día de pierna.' });
    expect((await call('/plan/sessions/m-q/date', json({ date: '2099-03-05' }, 'PUT'))).status).toBe(200);
    expect((await call('/plan/sessions/nope/date', json({ date: future }, 'PUT'))).status).toBe(404);
  });
});

describe('screens', () => {
  it('serve sleep and progress even with little data', async () => {
    await seedDays(ctx.db, [day('2030-03-01', { sleep_score: 85, sleep_seconds: 27000, sleep_start: '2030-03-01T00:30:00', sleep_end: '2030-03-01T08:00:00' })]);
    expect((await call('/sleep')).status).toBe(200);
    const progress = (await (await call('/progress')).json()) as { running: { kmPerWeek: unknown[] } };
    expect(progress.running.kmPerWeek).toHaveLength(12);
  });

  it('serve a metric over a period, and refuse unknown metrics or periods', async () => {
    const res = await call('/series?metric=hrv&period=month');
    expect(res.status).toBe(200);
    expect(((await res.json()) as { points: unknown[] }).points).toHaveLength(30);
    expect((await call('/series?metric=calories&period=month')).status).toBe(400);
    expect((await call('/series?metric=hrv&period=decade')).status).toBe(400);
  });
});

describe('settings', () => {
  it('no longer has a calorie phase', async () => {
    expect(await (await call('/settings')).json()).not.toHaveProperty('caloriePhase');
    expect((await call('/settings/calorie-phase', json({ phase: 'cut' }, 'PUT'))).status).toBe(404);
  });
});

describe('Today cards', () => {
  it('start empty (the app uses its default), save, and come back in order', async () => {
    expect(((await (await call('/settings')).json()) as { todayCards: unknown }).todayCards).toBeNull();
    expect((await call('/settings/today-cards', json({ cards: ['hrv', 'run', 'steps'] }, 'PUT'))).status).toBe(200);
    expect(((await (await call('/settings')).json()) as { todayCards: unknown }).todayCards).toEqual(['hrv', 'run', 'steps']);
  });

  it.each([{ cards: ['run', 'run'] }, { cards: ['nope'] }, {}])('rejects %j', async (body) => {
    expect((await call('/settings/today-cards', json(body, 'PUT'))).status).toBe(400);
  });
});

describe('the screens ask for what they need', () => {
  it('refuses a Today that is not a date', async () => {
    expect((await call('/today?date=ayer')).status).toBe(400);
    expect((await call('/today?date=2030-03-06')).status).toBe(200);
  });

  it('the activity list costs the same queries with one run or with many', async () => {
    const queries = async () => {
      let n = 0;
      const db = { prepare: (sql: string) => { n += 1; return ctx.db.prepare(sql); }, batch: ctx.db.batch.bind(ctx.db) };
      const response = await app.request('/api/activities', { headers: { Cookie: cookie } }, { ...env, DB: db });
      return { n, list: (await response.json()) as { id: string; threadId: string | null; paceSecPerKm: number | null }[] };
    };
    await seedActivities(ctx.db, [run('l1', '2030-06-01', { surface: 'treadmill' })]);
    const one = await queries();
    await seedActivities(ctx.db, ['l2', 'l3', 'l4'].map((id) => run(id, '2030-06-02', { surface: 'treadmill' })));
    await seedPlan(ctx.db, [{ id: 'lp', date: '2030-06-02', kind: 'quality', title: 'Umbral', main: [{ kind: 'run', minutes: 8, pace: ['4:45', '4:55'] }] }]);
    await ctx.db.prepare("UPDATE plan_sessions SET activity_id = 'l2' WHERE id = 'lp'").run();
    await ctx.db.prepare("INSERT INTO threads (id, kind, title, ref, unread, created_at, updated_at) VALUES ('lt', 'workout', 'Corrida', 'l2', 0, 'x', 'x')").run();
    const many = await queries();
    expect(many.list.find((a) => a.id === 'l2')).toMatchObject({ threadId: 'lt', paceSecPerKm: 290 });
    expect(many.list.find((a) => a.id === 'l3')).toMatchObject({ threadId: null, paceSecPerKm: null });
    expect(many.n).toBe(one.n);
  });
});
