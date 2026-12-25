import type Anthropic from '@anthropic-ai/sdk';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { weeklySummary } from '../src/coach/automatic';
import { MAIN_MODEL } from '../src/coach/models';
import { coachReply, type CoachClient } from '../src/coach/reply';
import { addMessage, createThread, readMessages } from '../src/coach/thread';
import { freshDb } from './helpers/db';
import { seedProfile } from './helpers/seed';

type Params = Anthropic.Beta.Messages.MessageCreateParamsNonStreaming;
type Message = Anthropic.Beta.Messages.BetaMessage;
const answer = (content: unknown[], stop_reason = 'end_turn') =>
  ({ id: 'm', type: 'message', role: 'assistant', model: MAIN_MODEL, content, stop_reason, usage: { input_tokens: 1, output_tokens: 1, cache_read_input_tokens: 0, cache_creation_input_tokens: 0 } }) as unknown as Message;
const text = (t: string) => answer([{ type: 'text', text: t }]);
const lookUp = answer([{ type: 'tool_use', id: 't1', name: 'get_days', input: { from: '2030-03-01', to: '2030-03-03' } }], 'tool_use');
function scripted(...replies: (Message | Error)[]): CoachClient & { calls: Params[] } {
  const calls: Params[] = [];
  return { calls, create: async (p) => { calls.push(structuredClone(p)); const r = replies.shift()!; if (r instanceof Error) throw r; return r; } };
}

let ctx: Awaited<ReturnType<typeof freshDb>>;
beforeAll(async () => { ctx = await freshDb(); await seedProfile(ctx.db); });
afterAll(async () => { await ctx.dispose(); });

/** D1 with one table out of reach, as when a read fails mid-reply. */
const without = (db: D1Database, table: string) =>
  new Proxy(db, { get: (target, key) => key === 'prepare'
    ? (sql: string) => { if (sql.includes(`FROM ${table}`)) throw new Error('D1 down'); return target.prepare(sql); }
    : (Reflect.get(target, key) as (...a: unknown[]) => unknown).bind(target) });

describe('a coach reply that fails half way', () => {
  it('a lookup that breaks goes back to the coach as an error, so the chat stays usable', async () => {
    const id = await createThread(ctx.db, 'own', 'Charla');
    await addMessage(ctx.db, id, 'user', { blocks: [{ type: 'text', text: '¿Cómo dormí?' }] });
    const client = scripted(lookUp, text('No pude leer esos días.'));
    await coachReply(without(ctx.db, 'days'), client, id, '2030-03-06', 'chat');
    expect(client.calls[1]!.messages.at(-1)!.content).toMatchObject([{ type: 'tool_result', tool_use_id: 't1', is_error: true }]);
    const stored = await readMessages(ctx.db, id);
    expect(stored.map((m) => m.role)).toEqual(['user', 'assistant', 'user', 'assistant']);
  });
});

describe('the weekly summary', () => {
  it('is written on the next try when the first one failed, and only once', async () => {
    await expect(weeklySummary(ctx.db, scripted(new Error('API down')), '2030-03-10')).rejects.toThrow('API down');
    const id = await weeklySummary(ctx.db, scripted(text('Semana completa.')), '2030-03-10');
    expect(id).not.toBeNull();
    expect((await readMessages(ctx.db, id!)).at(-1)!.role).toBe('assistant');
    expect(await ctx.db.prepare("SELECT COUNT(*) AS n FROM threads WHERE kind = 'week'").first('n')).toBe(1);
    expect(await weeklySummary(ctx.db, scripted(), '2030-03-10')).toBeNull();
  });

  it('asked for days later, tells the coach the real date', async () => {
    const client = scripted(text('Semana completa.'));
    await weeklySummary(ctx.db, client, '2030-02-25', '2030-03-06');
    expect(JSON.stringify(client.calls[0]!.system)).toContain('2030-03-06');
  });
});
