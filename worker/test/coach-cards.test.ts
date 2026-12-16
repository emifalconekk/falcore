import type Anthropic from '@anthropic-ai/sdk';
import type { ChatPart } from '@panel/core';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import app from '../src/index';
import { createSession } from '../src/auth';
import { MAIN_MODEL } from '../src/coach/models';
import { coachReply, type CoachClient } from '../src/coach/reply';
import { addMessage, createThread, readMessages } from '../src/coach/thread';
import { runTool } from '../src/coach/tools';
import { writeSetting } from '../src/db/profile';
import { freshDb } from './helpers/db';
import { run, seedActivities, seedProfile } from './helpers/seed';

type Params = Anthropic.Beta.Messages.MessageCreateParamsNonStreaming;
type Message = Anthropic.Beta.Messages.BetaMessage;
type ToolResult = Anthropic.Beta.Messages.BetaToolResultBlockParam;

const TODAY = '2030-03-06';
const laps = [
  { intensityType: 'WARMUP', wktStepIndex: 0, duration: 600, distance: 1600, averageHR: 140, maxHR: 150 },
  { intensityType: 'ACTIVE', wktStepIndex: 1, duration: 300, distance: 1000, averageHR: 171, maxHR: 176 },
];

let ctx: Awaited<ReturnType<typeof freshDb>>;
let env: Record<string, unknown>;
let cookie = '';
const call = (path: string) => app.request(`/api${path}`, { headers: { Cookie: cookie } }, env);

const usage = { input_tokens: 1, output_tokens: 1, cache_read_input_tokens: 0, cache_creation_input_tokens: 0 };
const answer = (content: unknown[], stop_reason: string): Message => ({ id: 'm', type: 'message', role: 'assistant', model: MAIN_MODEL, content, stop_reason, usage }) as unknown as Message;
function scripted(...replies: Message[]): CoachClient & { calls: Params[] } {
  const calls: Params[] = [];
  return { calls, create: async (params) => { calls.push(structuredClone(params)); return replies.shift()!; } };
}

beforeAll(async () => {
  ctx = await freshDb();
  env = { DB: ctx.db, APP_VERSION: 'dev', TIMEZONE: 'America/Montevideo' };
  await seedProfile(ctx.db);
  await seedActivities(ctx.db, [run('r-late', '2030-03-05', { name: 'Umbral' }), run('r-full', '2030-03-05', { name: 'Series', laps: JSON.stringify(laps) })]);
  cookie = `panel_session=${await createSession(ctx.db)}`;
});
afterAll(async () => { await ctx.dispose(); });

describe('cards the coach shows', () => {
  it('the coach gets the data of the card it asks for before writing, and the card shows even if the text forgets its marker', async () => {
    const thread = await createThread(ctx.db, 'own', 'Charla');
    await addMessage(ctx.db, thread, 'user', { blocks: [{ type: 'text', text: '¿Cómo me fueron las series?' }] });
    const client = scripted(
      answer([{ type: 'tool_use', id: 'c1', name: 'show_card', input: { card: 'series r-full' } }], 'tool_use'),
      answer([{ type: 'text', text: 'La serie salió a 5:00.' }], 'end_turn'),
    );
    await coachReply(ctx.db, client, thread, TODAY, 'chat');

    const result = (client.calls[1]!.messages.at(-1)!.content as ToolResult[])[0]!;
    expect(result.is_error).toBe(false);
    expect(String(result.content)).toContain('"paceSecKm":300');
    const view = (await readMessages(ctx.db, thread)).at(-1)!.stored.view!;
    expect(view.map((p) => p.kind)).toEqual(['text', 'block']);
  });

  it('a card that could not be built is built again when the chat opens, once the run has its detail', async () => {
    const thread = await createThread(ctx.db, 'own', 'Charla');
    await addMessage(ctx.db, thread, 'user', { blocks: [{ type: 'text', text: 'Tabla de series' }] });
    await coachReply(ctx.db, scripted(answer([{ type: 'text', text: 'Acá van.\n[[block series r-late]]' }], 'end_turn')), thread, TODAY, 'chat');
    expect((await readMessages(ctx.db, thread)).at(-1)!.stored.view!.map((p) => p.kind)).toEqual(['text', 'missing']);

    await ctx.db.prepare('UPDATE activities SET laps = ? WHERE id = ?').bind(JSON.stringify(laps), 'r-late').run();
    const opened = (await (await call(`/threads/${thread}`)).json()) as { messages: { parts: ChatPart[] }[] };
    expect(opened.messages.at(-1)!.parts[1]).toMatchObject({ kind: 'block', block: { type: 'series' } });
    expect((await readMessages(ctx.db, thread)).at(-1)!.stored.view![1]!.kind).toBe('block');
  });

  it('the coach knows the local time, and the forecast for today leaves out the hours already gone', async () => {
    await writeSetting(ctx.db, 'forecast', [7, 8, 9, 10, 20].map((h) => ({ time: `${TODAY}T${String(h).padStart(2, '0')}:00`, tempC: h === 7 ? 10 : 20, precipProb: 0 })));
    const result = JSON.parse((await runTool(ctx.db, 'get_forecast', { date: TODAY }, `${TODAY}T10:12`)).content) as { hours: { time: string }[]; best: { time: string } }[];
    expect(result[0]!.hours.map((h) => h.time.slice(11))).toEqual(['20:00']);
    expect(result[0]!.best.time).toBe(`${TODAY}T20:00`);

    const thread = await createThread(ctx.db, 'own', 'Charla');
    await addMessage(ctx.db, thread, 'user', { blocks: [{ type: 'text', text: '¿A qué hora corro?' }] });
    const client = scripted(answer([{ type: 'text', text: 'A las 20.' }], 'end_turn'));
    await coachReply(ctx.db, client, thread, TODAY, 'chat', [], '10:12');
    expect(JSON.stringify(client.calls[0]!.system)).toContain('10:12');
  });
});
