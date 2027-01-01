// One coach turn: send the thread, run any tool calls, store everything, log the cost.
import type Anthropic from '@anthropic-ai/sdk';
import type { ChatPart } from '@panel/core';
import { buildParts, cardForCoach } from './blocks';
import { logCost, MAIN_MODEL, modelFor, spentThisMonth } from './models';
import { COACH_PROMPT, contextBlock } from './prompt';
import { addMessage, addMessages, readDated, textOf, type Stored } from './thread';
import { runTool, TOOLS } from './tools';
import { proposeWorkout } from './workouts';

type Message = Anthropic.Beta.Messages.BetaMessage;
type Params = Anthropic.Beta.Messages.MessageCreateParamsNonStreaming;
/** The one SDK call used here, so tests can pass a fake. */
export type CoachClient = { create: (params: Params) => Promise<Message> };

type ToolResult = Anthropic.Beta.Messages.BetaToolResultBlockParam;

export class CoachUnavailable extends Error {}

const MAX_TOOL_ROUNDS = 6;
const REFUSED = 'No puedo ayudarte con eso.';

function paramsFor(model: string, system: Params['system'], messages: Params['messages']): Params {
  const base: Params = {
    model, max_tokens: 4000, system, tools: TOOLS, messages, output_config: { effort: 'medium' },
    // The API rejects past thinking once the system changes, and ours carries the time, the memory and the profile as they are now.
    thinking: { type: 'adaptive', block_binding: { prefix_mismatch_behavior: 'drop_block' } },
    betas: ['thinking-binding-controls-2026-08-01'],
  };
  // Server-side fallback exists for Sonnet, not for Haiku.
  return model === MAIN_MODEL ? { ...base, betas: [...base.betas!, 'server-side-fallback-2026-07-01'], fallbacks: 'default' } : base;
}

/** One turn per role change: a chat's hidden topic and the first question go to the coach as one message. Each question says when it was asked. */
function asTurns(stored: { role: 'user' | 'assistant'; stored: Stored }[]): Params['messages'] {
  const turns: Params['messages'] = [];
  for (const m of stored) {
    const { askedAt } = m.stored;
    const blocks: Stored['blocks'] = askedAt ? [...m.stored.blocks, { type: 'text', text: `[Asked on ${askedAt}]` }] : m.stored.blocks;
    const last = turns.at(-1);
    if (last?.role === m.role) (last.content as Stored['blocks']).push(...blocks);
    else turns.push({ role: m.role, content: [...blocks] });
  }
  return turns;
}

/** The coach's parts, with the template's fixed blocks it did not ask for placed after its first paragraph. */
async function withFixed(db: D1Database, text: string, fixed: string[], today: string): Promise<ChatPart[]> {
  const parts = await buildParts(db, text, today);
  const missing = [...new Set(fixed)].filter((marker) => !text.split('\n').some((line) => line.trim() === marker));
  if (!missing.length) return parts;
  const added = await buildParts(db, missing.join('\n'), today);
  const at = parts[0]?.kind === 'text' ? 1 : 0;
  return [...parts.slice(0, at), ...added, ...parts.slice(at)];
}

/** `fixed` are the blocks this kind of reply always carries (see the reply templates); `time` is the local HH:MM. */
export async function coachReply(db: D1Database, client: CoachClient, threadId: string, today: string, purpose: string, fixed: string[] = [], time?: string): Promise<string> {
  const model = modelFor(await spentThisMonth(db));
  if (!model) throw new CoachUnavailable('monthly AI budget reached');
  // Nothing here may change from one question to the next: a change makes the API charge the whole chat as new.
  const system: Params['system'] = [
    { type: 'text', text: COACH_PROMPT, cache_control: { type: 'ephemeral' } },
    { type: 'text', text: await contextBlock(db, today) },
  ];
  const messages = asTurns(await readDated(db, threadId, time ? `${today} ${time}` : today));
  const remembered: ChatPart[] = [];
  const workouts = new Map<string, ChatPart>(); // one card per day: a new version takes the place of the last
  const always = [...fixed];

  const answerCall = async (call: Anthropic.Beta.Messages.BetaToolUseBlock): Promise<ToolResult> => {
    const input = call.input as { text?: unknown; date?: unknown; exercise?: unknown; card?: unknown };
    if (call.name === 'show_card') {
      const card = await cardForCoach(db, String(input.card ?? ''), today);
      if (card.part.kind === 'block') always.push(card.marker);
      const content = card.part.kind === 'block' ? JSON.stringify(card.part.block) : String((card.part as { text: string }).text);
      return { type: 'tool_result' as const, tool_use_id: call.id, content, is_error: card.part.kind !== 'block' };
    }
    if (call.name === 'propose_workout') {
      const { content, isError, action } = await proposeWorkout(db, call.input as Record<string, unknown>, today);
      if (action) workouts.set(action.workout.date, { kind: 'action', action });
      return { type: 'tool_result' as const, tool_use_id: call.id, content, is_error: isError };
    }
    const result = await runTool(db, call.name, call.input as Record<string, unknown>, time && `${today}T${time}`);
    // A weather answer always shows the forecast of the day it looked up.
    if (call.name === 'get_forecast' && typeof input.date === 'string' && !result.isError) always.push(`[[block forecast ${input.date}]]`);
    if (call.name === 'propose_gym_note' && !result.isError) {
      const { exercise } = JSON.parse(result.content) as { exercise: string };
      remembered.push({ kind: 'action', action: { type: 'gymnote', exerciseId: String(input.exercise), title: exercise, text: String(input.text).trim(), state: 'pending' } });
    }
    if (call.name === 'remember' && !result.isError) remembered.push({ kind: 'note', text: `Guardado en tu memoria: ${String(input.text).trim()}` });
    return { type: 'tool_result' as const, tool_use_id: call.id, content: result.content, is_error: result.isError };
  };

  for (let round = 0; round <= MAX_TOOL_ROUNDS; round++) {
    const response = await client.create({ ...paramsFor(model, system, messages), cache_control: { type: 'ephemeral' } });
    await logCost(db, response.model ?? model, purpose, response.usage, threadId);
    const blocks = response.content as Anthropic.Beta.Messages.BetaContentBlockParam[];
    if (response.stop_reason === 'refusal') {
      await addMessage(db, threadId, 'assistant', { blocks: [{ type: 'text', text: REFUSED }] });
      return REFUSED;
    }
    const final = response.stop_reason !== 'tool_use';
    if (final) {
      const view = [...(await withFixed(db, textOf(blocks), always, today)), ...workouts.values(), ...remembered];
      await addMessage(db, threadId, 'assistant', { blocks, hidden: false, view });
      return textOf(blocks);
    }

    const calls = response.content.filter((b): b is Anthropic.Beta.Messages.BetaToolUseBlock => b.type === 'tool_use');
    const results = await Promise.all(
      calls.map((call) => answerCall(call).catch((): ToolResult => ({ type: 'tool_result', tool_use_id: call.id, content: 'the lookup failed', is_error: true }))),
    );
    // Together: a call stored without its result would break every later turn of the chat.
    await addMessages(db, threadId, [{ role: 'assistant', stored: { blocks, hidden: true } }, { role: 'user', stored: { blocks: results, hidden: true } }]);
    messages.push({ role: 'assistant', content: blocks }, { role: 'user', content: results });
  }
  throw new Error('too many tool rounds');
}
