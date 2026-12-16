import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import app from '../src/index';
import { createSession } from '../src/auth';
import { addMessage, createThread } from '../src/coach/thread';
import { freshDb } from './helpers/db';
import { run, seedActivities, seedProfile } from './helpers/seed';

const laps = [
  { intensityType: 'WARMUP', wktStepIndex: 0, duration: 600, distance: 1600, averageHR: 140, maxHR: 150 },
  { intensityType: 'ACTIVE', wktStepIndex: 1, duration: 300, distance: 1000, averageHR: 171, maxHR: 176 },
];

let ctx: Awaited<ReturnType<typeof freshDb>>;
let env: Record<string, unknown>;
let cookie = '';
const call = (path: string) => app.request(`/api${path}`, { headers: { Cookie: cookie } }, env);
const threadCount = () => ctx.db.prepare('SELECT COUNT(*) AS n FROM threads').first<number>('n');

beforeAll(async () => {
  ctx = await freshDb();
  env = { DB: ctx.db, APP_VERSION: 'dev', TIMEZONE: 'America/Montevideo' };
  await seedProfile(ctx.db);
  await seedActivities(ctx.db, [run('r1', '2030-03-05', { name: 'Umbral', distance_m: 8000, duration_s: 2400, avg_hr: 160, temp_c: 21, laps: JSON.stringify(laps) })]);
  cookie = `panel_session=${await createSession(ctx.db)}`;
});
afterAll(async () => { await ctx.dispose(); });

describe('how a run went', () => {
  it('opening an activity gives how it went, with its reps, and creates no chat', async () => {
    const before = await threadCount();
    const response = await call('/activities/r1');
    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({ activity: { id: 'r1', name: 'Umbral', distanceKm: 8 }, tempC: 21, series: { type: 'series' }, threadId: null });
    expect(await threadCount()).toBe(before);
  });

  it('an unknown activity is not found', async () => {
    expect((await call('/activities/nope')).status).toBe(404);
  });
});

describe('the chat list', () => {
  it('leaves out chats with nothing visible in them', async () => {
    const empty = await createThread(ctx.db, 'own', 'Vacía');
    const topicOnly = await createThread(ctx.db, 'own', 'Mi HRV');
    await addMessage(ctx.db, topicOnly, 'user', { blocks: [{ type: 'text', text: '[Chat abierto desde el panel sobre: hrv]' }], hidden: true });
    const talked = await createThread(ctx.db, 'own', 'Con mensajes');
    await addMessage(ctx.db, talked, 'user', { blocks: [{ type: 'text', text: 'Hola' }] });
    const ids = ((await (await call('/threads')).json()) as { id: string }[]).map((t) => t.id);
    expect(ids).toContain(talked);
    expect(ids).not.toContain(empty);
    expect(ids).not.toContain(topicOnly);
  });
});
