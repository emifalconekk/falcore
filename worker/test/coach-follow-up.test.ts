import type Anthropic from '@anthropic-ai/sdk';
import { afterAll, beforeAll, expect, it } from 'vitest';
import { MAIN_MODEL } from '../src/coach/models';
import { coachReply, type CoachClient } from '../src/coach/reply';
import { addMessage, createThread } from '../src/coach/thread';
import { freshDb } from './helpers/db';
import { seedProfile } from './helpers/seed';

type Params = Anthropic.Beta.Messages.MessageCreateParamsNonStreaming;
type Message = Anthropic.Beta.Messages.BetaMessage;

let ctx: Awaited<ReturnType<typeof freshDb>>;
beforeAll(async () => { ctx = await freshDb(); await seedProfile(ctx.db); });
afterAll(async () => { await ctx.dispose(); });

/** Like the API: a thinking block only comes back with the system it was written under, unless the request lets it be dropped. */
function apiThatBindsThinking(): CoachClient {
  const boundTo = new Map<string, string>();
  return {
    create: async (params: Params) => {
      const system = JSON.stringify(params.system);
      const canDrop = params.betas?.includes('thinking-binding-controls-2026-08-01')
        && params.thinking?.type === 'adaptive' && params.thinking.block_binding?.prefix_mismatch_behavior === 'drop_block';
      const sentBack = params.messages.flatMap((m) => m.content as Anthropic.Beta.Messages.BetaContentBlockParam[]).filter((b) => b.type === 'thinking');
      if (!canDrop && sentBack.some((b) => boundTo.get(b.signature) !== system)) throw new Error('400 The block is bound to a different conversation');
      const signature = `s${boundTo.size}`;
      boundTo.set(signature, system);
      return {
        id: 'm', type: 'message', role: 'assistant', model: MAIN_MODEL, stop_reason: 'end_turn',
        content: [{ type: 'thinking', thinking: '', signature }, { type: 'text', text: `Respuesta ${signature}` }],
        usage: { input_tokens: 1, output_tokens: 1, cache_read_input_tokens: 0, cache_creation_input_tokens: 0 },
      } as unknown as Message;
    },
  };
}

it.each([['Sonnet', 0], ['Haiku, past 4 USD', 4]])('answers a follow-up sent minutes after the first reply (%s)', async (_model, spent) => {
  await ctx.db.prepare("INSERT INTO ai_costs (at, model, purpose, input_tokens, output_tokens, cache_read_tokens, cache_write_tokens, usd) VALUES (?, 'x', 'test', 0, 0, 0, 0, ?)").bind(new Date().toISOString(), spent).run();
  const client = apiThatBindsThinking();
  const thread = await createThread(ctx.db, 'own', 'Larga');
  const ask = async (question: string, time: string) => {
    await addMessage(ctx.db, thread, 'user', { blocks: [{ type: 'text', text: question }] });
    return coachReply(ctx.db, client, thread, '2030-03-06', 'chat', [], time);
  };
  expect(await ask('¿La hago hoy?', '16:34')).toBe('Respuesta s0');
  expect(await ask('¿A qué ritmo?', '16:36')).toBe('Respuesta s1');
});
