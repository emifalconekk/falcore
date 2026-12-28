import type Anthropic from '@anthropic-ai/sdk';
import { beforeAll, describe, expect, it } from 'vitest';
import app from '../src/index';
import { createSession } from '../src/auth';
import { CHEAP_MODEL } from '../src/coach/models';
import type { CoachClient } from '../src/coach/reply';
import { addMessage, createThread, NEW_CHAT_TITLE, nameThread } from '../src/coach/thread';
import { useDb } from './helpers/db';
import { seedProfile } from './helpers/seed';

type Params = Anthropic.Beta.Messages.MessageCreateParamsNonStreaming;

const ctx = useDb();
let env: Record<string, unknown>;
let cookie = '';
const call = (path: string, init: RequestInit = {}) =>
  app.request(`/api${path}`, { ...init, headers: { 'Content-Type': 'application/json', Cookie: cookie } }, env);
type Summary = { id: string; title: string; pinned: boolean };

beforeAll(async () => {
  env = { DB: ctx.db, APP_VERSION: 'dev', TIMEZONE: 'America/Montevideo' };
  await seedProfile(ctx.db);
  cookie = `panel_session=${await createSession(ctx.db)}`;
});

describe('the chat list', () => {
  it('keeps pinned chats on top, and a chat can be unpinned', async () => {
    const older = await createThread(ctx.db, 'own', 'Viejo');
    await addMessage(ctx.db, older, 'user', { blocks: [{ type: 'text', text: 'hola' }] });
    const newer = await createThread(ctx.db, 'own', 'Nuevo');
    await addMessage(ctx.db, newer, 'user', { blocks: [{ type: 'text', text: 'hola' }] });
    expect((await call(`/threads/${older}/pin`, { method: 'PUT', body: JSON.stringify({ pinned: true }) })).status).toBe(200);
    const list = (await (await call('/threads')).json()) as Summary[];
    expect(list.map((t) => [t.title, t.pinned])).toEqual([['Viejo', true], ['Nuevo', false]]);
    await call(`/threads/${older}/pin`, { method: 'PUT', body: JSON.stringify({ pinned: false }) });
    expect(((await (await call('/threads')).json()) as Summary[])[0]!.title).toBe('Nuevo');
    expect((await call('/threads/nope/pin', { method: 'PUT', body: JSON.stringify({ pinned: true }) })).status).toBe(404);
  });

  it('deletes a chat with its messages', async () => {
    const id = await createThread(ctx.db, 'own', 'Para borrar');
    await addMessage(ctx.db, id, 'user', { blocks: [{ type: 'text', text: 'hola' }] });
    expect((await call(`/threads/${id}`, { method: 'DELETE' })).status).toBe(200);
    expect(await ctx.db.prepare('SELECT COUNT(*) AS n FROM messages WHERE thread_id = ?').bind(id).first('n')).toBe(0);
    expect((await call(`/threads/${id}`, { method: 'DELETE' })).status).toBe(404);
  });

  it('a new free chat starts as "Charla nueva"', async () => {
    env.ANTHROPIC_API_KEY = 'not-a-real-key';
    const { id } = (await (await call('/threads', { method: 'POST', body: JSON.stringify({ kind: 'free' }) })).json()) as { id: string };
    expect(((await (await call(`/threads/${id}`)).json()) as { title: string }).title).toBe(NEW_CHAT_TITLE);
    delete env.ANTHROPIC_API_KEY;
  });
});

describe('nameThread', () => {
  const client = (title: string): CoachClient & { calls: Params[] } => {
    const calls: Params[] = [];
    return {
      calls,
      create: async (params) => {
        calls.push(params);
        return { id: 'm', type: 'message', role: 'assistant', model: CHEAP_MODEL, content: [{ type: 'text', text: title }], stop_reason: 'end_turn', usage: { input_tokens: 50, output_tokens: 8, cache_read_input_tokens: 0, cache_creation_input_tokens: 0 } } as unknown as Anthropic.Beta.Messages.BetaMessage;
      },
    };
  };

  it('names a new chat from the conversation with the cheap model, once', async () => {
    const id = await createThread(ctx.db, 'own', NEW_CHAT_TITLE);
    await addMessage(ctx.db, id, 'user', { blocks: [{ type: 'text', text: '¿A qué ritmo hago el fondo del sábado?' }] });
    await addMessage(ctx.db, id, 'assistant', { blocks: [{ type: 'text', text: 'A 5:40 el km.' }] });
    const fake = client('"Ritmo del fondo del sábado."');
    await nameThread(ctx.db, fake, id);
    expect(await ctx.db.prepare('SELECT title FROM threads WHERE id = ?').bind(id).first('title')).toBe('Ritmo del fondo del sábado');
    expect(fake.calls[0]!.model).toBe(CHEAP_MODEL);
    expect(JSON.stringify(fake.calls[0]!.messages)).toContain('fondo del sábado');
    await nameThread(ctx.db, fake, id);
    expect(fake.calls).toHaveLength(1);
  });

  it('asks for the title without thinking, which would spend its few tokens before writing it', async () => {
    const id = await createThread(ctx.db, 'own', NEW_CHAT_TITLE);
    await addMessage(ctx.db, id, 'user', { blocks: [{ type: 'text', text: '¿Cómo dormí?' }] });
    const fake = client('Cómo dormí anoche');
    await nameThread(ctx.db, fake, id);
    expect(fake.calls[0]!.thinking).toEqual({ type: 'disabled' });
  });
});
