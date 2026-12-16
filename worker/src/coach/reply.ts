// One coach turn: send the thread, run any tool calls, store everything, log the cost.
import type Anthropic from '@anthropic-ai/sdk';
import type { ChatPart } from '@panel/core';
import { buildParts } from './blocks';
import { logCost, MAIN_MODEL, modelFor, spentThisMonth } from './models';
import { COACH_PROMPT, contextBlock } from './prompt';
import { addMessage, readMessages, textOf, type Stored } from './thread';
import { runTool, TOOLS } from './tools';

type Message = Anthropic.Beta.Messages.BetaMessage;
type Params = Anthropic.Beta.Messages.MessageCreateParamsNonStreaming;
/** The one SDK call used here, so tests can pass a fake. */
export type CoachClient = { create: (params: Params) => Promise<Message> };

export class CoachUnavailable extends Error {}

const MAX_TOOL_ROUNDS = 6;
const REFUSED = 'No puedo ayudarte con eso.';

function paramsFor(model: string, system: Params['system'], messages: Params['messages']): Params {
  const base: Params = { model, max_tokens: 4000, system, tools: TOOLS, messages, output_config: { effort: 'medium' } };
  // Server-side fallback exists for Sonnet, not for Haiku.
  return model === MAIN_MODEL ? { ...base, betas: ['server-side-fallback-2026-07-01'], fallbacks: 'default' } : base;
}

/** One turn per role change: a chat's hidden topic and the first question go to the coach as one message. */
function asTurns(stored: { role: 'user' | 'assistant'; stored: Stored }[]): Params['messages'] {
  const turns: Params['messages'] = [];
  for (const m of stored) {
    const last = turns.at(-1);
    if (last?.role === m.role) (last.content as Stored['blocks']).push(...m.stored.blocks);
    else turns.push({ role: m.role, content: [...m.stored.blocks] });
  }
  return turns;
}

export async function coachReply(db: D1Database, client: CoachClient, threadId: string, today: string, purpose: string): Promise<string> {
  const model = modelFor(await spentThisMonth(db));
  if (!model) throw new CoachUnavailable('monthly AI budget reached');
  const system: Params['system'] = [
    { type: 'text', text: COACH_PROMPT, cache_control: { type: 'ephemeral' } },
    { type: 'text', text: await contextBlock(db, today) },
  ];
  const messages = asTurns(await readMessages(db, threadId));
  const remembered: ChatPart[] = [];

  for (let round = 0; round <= MAX_TOOL_ROUNDS; round++) {
    const response = await client.create({ ...paramsFor(model, system, messages), cache_control: { type: 'ephemeral' } });
    await logCost(db, response.model ?? model, purpose, response.usage);
    const blocks = response.content as Anthropic.Beta.Messages.BetaContentBlockParam[];
    if (response.stop_reason === 'refusal') {
      await addMessage(db, threadId, 'assistant', { blocks: [{ type: 'text', text: REFUSED }] });
      return REFUSED;
    }
    const final = response.stop_reason !== 'tool_use';
    const view = final ? [...(await buildParts(db, textOf(blocks), today)), ...remembered] : undefined;
    await addMessage(db, threadId, 'assistant', { blocks, hidden: !final, view });
    messages.push({ role: 'assistant', content: blocks });
    if (final) return textOf(blocks);

    const calls = response.content.filter((b): b is Anthropic.Beta.Messages.BetaToolUseBlock => b.type === 'tool_use');
    const results: Anthropic.Beta.Messages.BetaToolResultBlockParam[] = await Promise.all(
      calls.map(async (call) => {
        const result = await runTool(db, call.name, call.input as Record<string, unknown>);
        const input = call.input as { text?: unknown };
        if (call.name === 'remember' && !result.isError) remembered.push({ kind: 'note', text: `Guardado en tu memoria: ${String(input.text).trim()}` });
        return { type: 'tool_result' as const, tool_use_id: call.id, content: result.content, is_error: result.isError };
      }),
    );
    await addMessage(db, threadId, 'user', { blocks: results, hidden: true });
    messages.push({ role: 'user', content: results });
  }
  throw new Error('too many tool rounds');
}
