import type Anthropic from '@anthropic-ai/sdk';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import app from '../src/index';
import { createSession } from '../src/auth';
import { coachReply, type CoachClient } from '../src/coach/reply';
import { MAIN_MODEL } from '../src/coach/models';
import { freshDb } from './helpers/db';
import { seedProfile } from './helpers/seed';

type Params = Anthropic.Beta.Messages.MessageCreateParamsNonStreaming;

let ctx: Awaited<ReturnType<typeof freshDb>>;
let env: Record<string, unknown>;
let cookie = '';
const call = (path: string, init: RequestInit = {}) =>
  app.request(`/api${path}`, { ...init, headers: { 'Content-Type': 'application/json', Cookie: cookie } }, env);

beforeAll(async () => {
  ctx = await freshDb();
  // A key that would fail if anything called the API while opening the chat.
  env = { DB: ctx.db, APP_VERSION: 'dev', TIMEZONE: 'America/Montevideo', ANTHROPIC_API_KEY: 'not-a-real-key' };
  await seedProfile(ctx.db);
  cookie = `panel_session=${await createSession(ctx.db)}`;
});
afterAll(async () => { await ctx.dispose(); });

describe('"Charlar sobre esto"', () => {
  it('opens an empty chat titled with the topic, without asking the coach', async () => {
    const created = await call('/threads', { method: 'POST', body: JSON.stringify({ kind: 'free', request: 'hrv' }) });
    expect(created.status).toBe(201);
    const { id } = (await created.json()) as { id: string };
    expect(await (await call(`/threads/${id}`)).json()).toMatchObject({ title: 'Mi HRV', messages: [] });
    expect(await ctx.db.prepare('SELECT COUNT(*) AS n FROM ai_costs').first('n')).toBe(0);
  });

  it('gives the coach the topic together with the first question', async () => {
    const created = await call('/threads', { method: 'POST', body: JSON.stringify({ kind: 'free', request: 'hrv' }) });
    const { id } = (await created.json()) as { id: string };
    const calls: Params[] = [];
    const client: CoachClient = {
      create: async (params) => {
        calls.push(structuredClone(params));
        return { id: 'm', type: 'message', role: 'assistant', model: MAIN_MODEL, content: [{ type: 'text', text: 'Viene bien.' }], stop_reason: 'end_turn', usage: { input_tokens: 1, output_tokens: 1, cache_read_input_tokens: 0, cache_creation_input_tokens: 0 } } as unknown as Anthropic.Beta.Messages.BetaMessage;
      },
    };
    const { addMessage } = await import('../src/coach/thread');
    await addMessage(ctx.db, id, 'user', { blocks: [{ type: 'text', text: '¿Y esto es malo?' }] });
    await coachReply(ctx.db, client, id, '2030-03-06', 'chat');
    const messages = calls[0]!.messages;
    expect(messages).toHaveLength(1);
    expect(JSON.stringify(messages[0]!.content)).toMatch(/HRV[\s\S]*¿Y esto es malo\?/);
  });
});
