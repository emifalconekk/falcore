import type Anthropic from '@anthropic-ai/sdk';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import app from '../src/index';
import { createSession } from '../src/auth';
import { analyzeRun } from '../src/coach/automatic';
import { MAIN_MODEL } from '../src/coach/models';
import type { CoachClient } from '../src/coach/reply';
import { syncAll } from '../src/sync/run';
import { buildToday } from '../src/views/today';
import { freshDb } from './helpers/db';
import { run, seedActivities, seedProfile } from './helpers/seed';

type Params = Anthropic.Beta.Messages.MessageCreateParamsNonStreaming;
const TODAY = '2030-03-06';

let ctx: Awaited<ReturnType<typeof freshDb>>;
let env: Record<string, unknown>;
let cookie = '';
const call = (path: string, init: RequestInit = {}) =>
  app.request(`/api${path}`, { ...init, headers: { 'Content-Type': 'application/json', Cookie: cookie } }, env);

function scripted(text: string): CoachClient & { calls: Params[] } {
  const calls: Params[] = [];
  return {
    calls,
    create: async (p) => {
      calls.push(structuredClone(p));
      return { id: 'm', type: 'message', role: 'assistant', model: MAIN_MODEL, content: [{ type: 'text', text }], stop_reason: 'end_turn', usage: { input_tokens: 1, output_tokens: 1, cache_read_input_tokens: 0, cache_creation_input_tokens: 0 } } as unknown as Anthropic.Beta.Messages.BetaMessage;
    },
  };
}

beforeAll(async () => {
  ctx = await freshDb();
  env = { DB: ctx.db, APP_VERSION: 'dev', TIMEZONE: 'America/Montevideo' };
  await seedProfile(ctx.db);
  await seedActivities(ctx.db, [run('x1', TODAY, { name: 'Cinta suave 30 min', surface: 'treadmill' })]);
  cookie = `panel_session=${await createSession(ctx.db)}`;
});
afterAll(async () => { await ctx.dispose(); });

describe('every run has one chat', () => {
  it('"Charlar sobre esto" opens the run chat, the same one every time, without the coach', async () => {
    const first = (await (await call('/activities/x1/chat', { method: 'POST', body: '{}' })).json()) as { id: string };
    const again = (await (await call('/activities/x1/chat', { method: 'POST', body: '{}' })).json()) as { id: string };
    expect(again.id).toBe(first.id);
    expect(await (await call(`/threads/${first.id}`)).json()).toMatchObject({ title: 'Cinta suave 30 min', messages: [] });
    expect((await call('/activities/nope/chat', { method: 'POST', body: '{}' })).status).toBe(404);
  });

  it('Analizar needs the AI connected', async () => {
    expect((await call('/activities/x1/chat', { method: 'POST', body: JSON.stringify({ analyze: true }) })).status).toBe(503);
  });

  it('analyzes inside that same chat, with the note, once', async () => {
    const { id } = (await (await call('/activities/x1/chat', { method: 'POST', body: '{}' })).json()) as { id: string };
    const client = scripted('Bien hecha. FC en zona todo el rato.\n\nMañana descanso.');
    expect(await analyzeRun(ctx.db, client, 'x1', TODAY, 'Cinta a 10 km/h')).toBe(id);
    expect(JSON.stringify(client.calls[0]!.messages)).toContain('Cinta a 10 km/h');
    expect(await analyzeRun(ctx.db, scripted('otra'), 'x1', TODAY)).toBeNull();
  });

  it('Today shows the verdict in one line and the way to the chat', async () => {
    const { lastRun } = await buildToday(ctx.db, TODAY);
    expect(lastRun).toMatchObject({ id: 'x1', analyzed: true, verdict: 'Bien hecha.' });
    expect(lastRun!.threadId).toBeTruthy();
  });

  it('syncing no longer writes analyses on its own', async () => {
    const before = await ctx.db.prepare('SELECT COUNT(*) AS n FROM ai_costs').first('n');
    await syncAll({ ...env, ANTHROPIC_API_KEY: 'k' } as never, async () => Response.json({ hourly: { time: [], temperature_2m: [], dew_point_2m: [], apparent_temperature: [], precipitation_probability: [], wind_speed_10m: [], weather_code: [] } }));
    expect(await ctx.db.prepare('SELECT COUNT(*) AS n FROM ai_costs').first('n')).toBe(before);
  });
});
