import type Anthropic from '@anthropic-ai/sdk';
import type { ChatPart } from '@panel/core';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { analyzeRun, weeklySummary } from '../src/coach/automatic';
import { MAIN_MODEL } from '../src/coach/models';
import { coachReply, type CoachClient } from '../src/coach/reply';
import { addMessage, createThread, readMessages } from '../src/coach/thread';
import { writeSetting } from '../src/db/profile';
import { freshDb } from './helpers/db';
import { run, seedActivities, seedPlan, seedProfile } from './helpers/seed';

type Params = Anthropic.Beta.Messages.MessageCreateParamsNonStreaming;
const answer = (content: unknown[], stop_reason = 'end_turn') =>
  ({ id: 'm', type: 'message', role: 'assistant', model: MAIN_MODEL, content, stop_reason, usage: { input_tokens: 1, output_tokens: 1, cache_read_input_tokens: 0, cache_creation_input_tokens: 0 } }) as unknown as Anthropic.Beta.Messages.BetaMessage;
function scripted(...replies: Anthropic.Beta.Messages.BetaMessage[]): CoachClient & { calls: Params[] } {
  const calls: Params[] = [];
  return { calls, create: async (p) => { calls.push(structuredClone(p)); return replies.shift()!; } };
}
const TODAY = '2030-03-10';

let ctx: Awaited<ReturnType<typeof freshDb>>;
beforeAll(async () => {
  ctx = await freshDb();
  await seedProfile(ctx.db);
  await seedActivities(ctx.db, [
    run('long0', '2030-02-09', { distance_m: 17500, duration_s: 5900 }),
    run('long1', '2030-02-23', { distance_m: 17000, duration_s: 5700 }),
    run('long2', '2030-03-09', { distance_m: 18000, duration_s: 6000 }),
    run('easy1', '2030-03-07', { distance_m: 8000, duration_s: 2700 }),
  ]);
  await seedPlan(ctx.db, [
    { id: 'p1', date: '2030-03-09', kind: 'long', title: 'Fondo 18 km', main: [] },
    { id: 'p2', date: '2030-03-07', kind: 'easy', title: 'Rodaje 8 km', main: [] },
  ]);
  await ctx.db.prepare("UPDATE plan_sessions SET status = 'done', activity_id = CASE id WHEN 'p1' THEN 'long2' ELSE 'easy1' END").run();
});
afterAll(async () => { await ctx.dispose(); });

const lastView = async (threadId: string) => (await readMessages(ctx.db, threadId)).at(-1)!.stored.view as ChatPart[];
const blocks = (parts: ChatPart[]) => parts.filter((p) => p.kind === 'block').map((p) => (p as Extract<ChatPart, { kind: 'block' }>).block.type);

describe('reply templates', () => {
  it('a long run analysis always carries the similar runs, and its prompt the template', async () => {
    const client = scripted(answer([{ type: 'text', text: 'Bien hecha.' }]));
    const thread = (await analyzeRun(ctx.db, client, 'long2', TODAY))!;
    expect(blocks(await lastView(thread))).toEqual(['similar']);
    expect(JSON.stringify(client.calls[0]!.messages)).toMatch(/Larga: veredicto/);
  });

  it('an easy run analysis carries no charts', async () => {
    const thread = (await analyzeRun(ctx.db, scripted(answer([{ type: 'text', text: 'Bien.' }])), 'easy1', TODAY))!;
    expect(blocks(await lastView(thread))).toEqual([]);
  });

  it('does not repeat a fixed block the coach already asked for', async () => {
    await ctx.db.prepare("UPDATE activities SET analyzed_at = NULL WHERE id = 'long1'").run();
    await seedPlan(ctx.db, [{ id: 'p3', date: '2030-02-23', kind: 'long', title: 'Fondo 17 km', main: [] }]);
    await ctx.db.prepare("UPDATE plan_sessions SET status = 'done', activity_id = 'long1' WHERE id = 'p3'").run();
    const thread = (await analyzeRun(ctx.db, scripted(answer([{ type: 'text', text: 'Mirá:\n[[block similar long1]]\nBien.' }])), 'long1', TODAY))!;
    expect(blocks(await lastView(thread))).toEqual(['similar']);
  });

  it('the weekly summary always carries the week', async () => {
    const thread = (await weeklySummary(ctx.db, scripted(answer([{ type: 'text', text: 'Semana completa.' }])), TODAY))!;
    expect(blocks(await lastView(thread))).toEqual(['week']);
  });

  it('a weather question carries the forecast of the day the coach looked up', async () => {
    await writeSetting(ctx.db, 'forecast', [{ time: '2030-03-11T07:00', tempC: 18, dewC: 12, precipProb: 0 }]);
    const thread = await createThread(ctx.db, 'own', 'Charla nueva');
    await addMessage(ctx.db, thread, 'user', { blocks: [{ type: 'text', text: '¿Cómo está mañana?' }] });
    await coachReply(ctx.db, scripted(
      answer([{ type: 'tool_use', id: 'f1', name: 'get_forecast', input: { date: '2030-03-11' } }], 'tool_use'),
      answer([{ type: 'text', text: 'Salí temprano.' }]),
    ), thread, TODAY, 'chat');
    expect(blocks(await lastView(thread))).toEqual(['forecast']);
  });
});
