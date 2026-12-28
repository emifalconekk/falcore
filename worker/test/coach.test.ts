import type Anthropic from '@anthropic-ai/sdk';
import { beforeAll, describe, expect, it } from 'vitest';
import { analyzeRun } from '../src/coach/automatic';
import { CHEAP_MODEL, costUsd, MAIN_MODEL, modelFor } from '../src/coach/models';
import { CoachUnavailable, coachReply } from '../src/coach/reply';
import { addMessage, createThread, readMessages } from '../src/coach/thread';
import { useDb } from './helpers/db';
import { scripted } from './helpers/coach';
import { run, seedActivities, seedProfile } from './helpers/seed';

type Message = Anthropic.Beta.Messages.BetaMessage;

const ctx = useDb();
beforeAll(async () => { await seedProfile(ctx.db); });

const usage = { input_tokens: 1000, output_tokens: 200, cache_read_input_tokens: 0, cache_creation_input_tokens: 0 };
const answer = (content: unknown[], stop_reason: string): Message => ({ id: 'm', type: 'message', role: 'assistant', model: MAIN_MODEL, content, stop_reason, usage }) as unknown as Message;

describe('model choice and cost', () => {
  it('uses Sonnet, then Haiku from 4 USD, and nothing from 5 USD', () => {
    expect(modelFor(0)).toBe(MAIN_MODEL);
    expect(modelFor(4)).toBe(CHEAP_MODEL);
    expect(modelFor(5)).toBeNull();
  });
  it('prices input, output and cache separately', () => {
    expect(costUsd(MAIN_MODEL, { input_tokens: 1_000_000, output_tokens: 100_000, cache_read_input_tokens: 1_000_000, cache_creation_input_tokens: 0 })).toBeCloseTo(2 + 1 + 0.1);
  });
});

describe('coachReply', () => {
  it('runs a tool call, sends the result back and stores only the visible turns', async () => {
    await seedActivities(ctx.db, [run('r1', '2030-03-05', { distance_m: 8000, duration_s: 2700 })]);
    const thread = await createThread(ctx.db, 'own', 'Charla');
    await addMessage(ctx.db, thread, 'user', { blocks: [{ type: 'text', text: '¿Cómo vengo?' }] });
    const client = scripted(
      answer([{ type: 'tool_use', id: 'tu1', name: 'get_activities', input: { from: '2030-03-01', to: '2030-03-06' } }], 'tool_use'),
      answer([{ type: 'text', text: 'Vas bien.' }], 'end_turn'),
    );
    expect(await coachReply(ctx.db, client, thread, '2030-03-06', 'chat')).toBe('Vas bien.');

    const second = client.calls[1]!;
    const toolResult = (second.messages.at(-1)!.content as Anthropic.Beta.Messages.BetaToolResultBlockParam[])[0]!;
    expect(toolResult).toMatchObject({ type: 'tool_result', tool_use_id: 'tu1', is_error: false });
    expect(String(toolResult.content)).toContain('"r1"');
    expect(second.model).toBe(MAIN_MODEL);
    expect(second.fallbacks).toBe('default');
    expect(JSON.stringify(second.system)).toContain('max HR');

    const visible = (await readMessages(ctx.db, thread)).filter((m) => !m.stored.hidden);
    expect(visible.map((m) => m.role)).toEqual(['user', 'assistant']);
    expect(await ctx.db.prepare('SELECT COUNT(*) AS n FROM ai_costs').first('n')).toBe(2);
  });

  it('rejects a tool range longer than 62 days as a tool error, not a crash', async () => {
    const thread = await createThread(ctx.db, 'own', 'Charla');
    await addMessage(ctx.db, thread, 'user', { blocks: [{ type: 'text', text: 'Todo el año' }] });
    const client = scripted(
      answer([{ type: 'tool_use', id: 'tu2', name: 'get_days', input: { from: '2030-01-01', to: '2030-12-31' } }], 'tool_use'),
      answer([{ type: 'text', text: 'Te muestro por partes.' }], 'end_turn'),
    );
    await coachReply(ctx.db, client, thread, '2030-03-06', 'chat');
    const result = (client.calls[1]!.messages.at(-1)!.content as Anthropic.Beta.Messages.BetaToolResultBlockParam[])[0]!;
    expect(result.is_error).toBe(true);
  });

  it('answers a refusal with a short message', async () => {
    const thread = await createThread(ctx.db, 'own', 'Charla');
    await addMessage(ctx.db, thread, 'user', { blocks: [{ type: 'text', text: '…' }] });
    expect(await coachReply(ctx.db, scripted(answer([], 'refusal')), thread, '2030-03-06', 'chat')).toBe('No puedo ayudarte con eso.');
  });

  it('stops when the month budget is spent', async () => {
    await ctx.db.prepare("INSERT INTO ai_costs (at, model, purpose, input_tokens, output_tokens, cache_read_tokens, cache_write_tokens, usd) VALUES (?, 'x', 'test', 0, 0, 0, 0, 10)").bind(new Date().toISOString()).run();
    const thread = await createThread(ctx.db, 'own', 'Charla');
    await expect(coachReply(ctx.db, scripted(), thread, '2030-03-06', 'chat')).rejects.toBeInstanceOf(CoachUnavailable);
    await ctx.db.prepare("DELETE FROM ai_costs WHERE purpose = 'test'").run();
  });
});

describe('analyzeRun', () => {
  it('creates one unread analysis thread per run and marks the run analyzed', async () => {
    const client = scripted(answer([{ type: 'text', text: 'Buena corrida.' }], 'end_turn'));
    const id = await analyzeRun(ctx.db, client, 'r1', '2030-03-06');
    expect(id).not.toBeNull();
    expect(await ctx.db.prepare('SELECT unread FROM threads WHERE id = ?').bind(id).first('unread')).toBe(1);
    expect(await ctx.db.prepare("SELECT analyzed_at FROM activities WHERE id = 'r1'").first('analyzed_at')).not.toBeNull();
    expect(await analyzeRun(ctx.db, scripted(), 'r1', '2030-03-06')).toBeNull();
  });
});
