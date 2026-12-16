import type Anthropic from '@anthropic-ai/sdk';
import type { ChatPart } from '@panel/core';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import app from '../src/index';
import { createSession } from '../src/auth';
import { buildParts } from '../src/coach/blocks';
import { MAIN_MODEL } from '../src/coach/models';
import { coachReply, type CoachClient } from '../src/coach/reply';
import { addMessage, createThread } from '../src/coach/thread';
import { writeSetting } from '../src/db/profile';
import { freshDb } from './helpers/db';
import { day, run, seedActivities, seedDays, seedPlan, seedProfile } from './helpers/seed';

type Message = Anthropic.Beta.Messages.BetaMessage;
const TODAY = '2030-03-06'; // Wednesday

let ctx: Awaited<ReturnType<typeof freshDb>>;
let env: Record<string, unknown>;
let cookie = '';
const call = (path: string, init: RequestInit = {}) =>
  app.request(`/api${path}`, { ...init, headers: { 'Content-Type': 'application/json', Cookie: cookie } }, env);

const answer = (content: unknown[], stop_reason: string): Message =>
  ({ id: 'm', type: 'message', role: 'assistant', model: MAIN_MODEL, content, stop_reason, usage: { input_tokens: 1, output_tokens: 1, cache_read_input_tokens: 0, cache_creation_input_tokens: 0 } }) as unknown as Message;
const scripted = (...replies: Message[]): CoachClient => ({ create: async () => replies.shift()! });

beforeAll(async () => {
  ctx = await freshDb();
  env = { DB: ctx.db, APP_VERSION: 'dev', TIMEZONE: 'America/Montevideo' };
  await seedProfile(ctx.db);
  await seedActivities(ctx.db, [
    run('r1', '2030-02-20', { distance_m: 10000, duration_s: 3300, avg_hr: 148 }),
    run('r2', '2030-03-01', { distance_m: 11000, duration_s: 3520, avg_hr: 146 }),
    run('r3', '2030-03-05', { distance_m: 10500, duration_s: 3300, avg_hr: 144, temp_c: 21 }),
    run('r4', '2030-03-03', { distance_m: 3000, duration_s: 900 }),
  ]);
  await seedDays(ctx.db, [day('2030-03-05', { sleep_seconds: 7 * 3600, deep_seconds: 3600, light_seconds: 14400, rem_seconds: 5400, awake_seconds: 1800 })]);
  await seedPlan(ctx.db, [
    { id: 's1', date: '2030-03-07', kind: 'easy', title: 'Rodaje 8 km', main: [] },
    { id: 's2', date: '2030-03-09', kind: 'long', title: 'Fondo 18 km', main: [] },
  ]);
  await writeSetting(ctx.db, 'forecast', [
    { time: '2030-03-07T07:00', tempC: 18, dewC: 12, precipProb: 0 },
    { time: '2030-03-07T21:00', tempC: 22, dewC: 17, precipProb: 0 },
  ]);
  cookie = `panel_session=${await createSession(ctx.db)}`;
});
afterAll(async () => { await ctx.dispose(); });

const kinds = (parts: ChatPart[]) => parts.map((p) => (p.kind === 'block' ? `block:${p.block.type}` : p.kind === 'action' ? `action:${p.action.type}` : p.kind));

describe('buildParts', () => {
  it('builds the blocks the coach asked for from stored data, between its text', async () => {
    const parts = await buildParts(ctx.db, 'Así viene.\n[[block trend vdot]]\n[[block forecast 2030-03-07]]\n[[block night 2030-03-05]]\n[[block similar r3]]\n[[block week 2030-03-04]]\nListo.', TODAY);
    expect(kinds(parts)).toEqual(['text', 'block:trend', 'block:forecast', 'block:night', 'block:similar', 'block:week', 'text']);
    const forecast = parts[2] as Extract<ChatPart, { kind: 'block' }>;
    expect(forecast.block).toMatchObject({ type: 'forecast', best: '2030-03-07T07:00' });
    const similar = (parts[4] as Extract<ChatPart, { kind: 'block' }>).block as Extract<ChatPart, { kind: 'block' }>['block'] & { type: 'similar' };
    // Same sport, within 20 % of the distance, last 90 days: the 3 km run stays out.
    expect(similar.runs.map((r) => [r.date, r.current])).toEqual([['2030-03-05', true], ['2030-03-01', false], ['2030-02-20', false]]);
  });

  it('says which block could not be built and keeps the rest', async () => {
    const parts = await buildParts(ctx.db, 'Hola.\n[[block forecast 2031-01-01]]\n[[block splits r3]]', TODAY);
    expect(parts).toEqual([
      { kind: 'text', text: 'Hola.' },
      { kind: 'missing', text: 'No hay pronóstico guardado para ese día.', marker: '[[block forecast 2031-01-01]]' },
      { kind: 'missing', text: 'No se pudo armar ese bloque.' },
    ]);
  });

  it('offers only actions the plan allows', async () => {
    const parts = await buildParts(ctx.db, '[[action watch s1 treadmill]]\n[[action move s1 2030-03-08]]\n[[action watch nope street]]\n[[action move s2 2030-03-01]]', TODAY);
    expect(parts).toEqual([
      { kind: 'action', action: { type: 'watch', sessionId: 's1', surface: 'treadmill', title: 'Rodaje 8 km · jue 7 mar', state: 'pending' } },
      { kind: 'action', action: { type: 'move', sessionId: 's1', from: '2030-03-07', to: '2030-03-08', title: 'Rodaje 8 km', state: 'pending' } },
    ]);
  });
});

describe('a coach message in the chat', () => {
  it('stores its parts, notes what it remembered, and lets an action be applied or dismissed', async () => {
    const thread = await createThread(ctx.db, 'own', 'Charla nueva');
    await addMessage(ctx.db, thread, 'user', { blocks: [{ type: 'text', text: '¿Paso el rodaje al viernes?' }] });
    await coachReply(ctx.db, scripted(
      answer([{ type: 'tool_use', id: 't1', name: 'remember', input: { category: 'schedule', text: 'Los jueves llega tarde del trabajo.' } }], 'tool_use'),
      answer([{ type: 'text', text: 'Sí, **queda bien**.\n[[action move s1 2030-03-08]]\n[[action watch s2 street]]' }], 'end_turn'),
    ), thread, TODAY, 'chat');

    const { messages } = (await (await call(`/threads/${thread}`)).json()) as { messages: { id: number; role: string; parts: ChatPart[] }[] };
    const reply = messages.at(-1)!;
    expect(kinds(reply.parts)).toEqual(['text', 'action:move', 'action:watch', 'note']);
    expect(reply.parts.at(-1)).toEqual({ kind: 'note', text: 'Guardado en tu memoria: Los jueves llega tarde del trabajo.' });

    const apply = await call(`/threads/${thread}/messages/${reply.id}/actions/1`, { method: 'POST', body: JSON.stringify({ decision: 'apply' }) });
    expect(await apply.json()).toEqual({ state: 'done' });
    expect(await ctx.db.prepare("SELECT date FROM plan_sessions WHERE id = 's1'").first('date')).toBe('2030-03-08');

    // Garmin is not configured here, so sending to the watch fails and can be retried.
    const watch = await call(`/threads/${thread}/messages/${reply.id}/actions/2`, { method: 'POST', body: JSON.stringify({ decision: 'apply' }) });
    expect(await watch.json()).toEqual({ state: 'failed' });
    await call(`/threads/${thread}/messages/${reply.id}/actions/2`, { method: 'POST', body: JSON.stringify({ decision: 'dismiss' }) });
    const after = (await (await call(`/threads/${thread}`)).json()) as { messages: { parts: ChatPart[] }[] };
    expect(after.messages.at(-1)!.parts.filter((p) => p.kind === 'action').map((p) => (p as Extract<ChatPart, { kind: 'action' }>).action.state)).toEqual(['done', 'dismissed']);
  });

  it('tells the chat how the coach is doing this month', async () => {
    const thread = await createThread(ctx.db, 'own', 'Charla nueva');
    const status = async () => ((await (await call(`/threads/${thread}`)).json()) as { coach: unknown }).coach;
    expect(await status()).toEqual({ state: 'offline', resetsOn: null });
    env.ANTHROPIC_API_KEY = 'k';
    expect(await status()).toEqual({ state: 'ok', resetsOn: null });
    const now = new Date();
    await ctx.db.prepare("INSERT INTO ai_costs (at, model, purpose, input_tokens, output_tokens, cache_read_tokens, cache_write_tokens, usd) VALUES (?, 'x', 'test', 0, 0, 0, 0, 4.2)").bind(now.toISOString()).run();
    const nextMonth = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 1)).toISOString().slice(0, 10);
    expect(await status()).toEqual({ state: 'cheap', resetsOn: nextMonth });
    await ctx.db.prepare("INSERT INTO ai_costs (at, model, purpose, input_tokens, output_tokens, cache_read_tokens, cache_write_tokens, usd) VALUES (?, 'x', 'test', 0, 0, 0, 0, 1)").bind(now.toISOString()).run();
    expect(await status()).toEqual({ state: 'capped', resetsOn: nextMonth });
    delete env.ANTHROPIC_API_KEY;
  });
});
