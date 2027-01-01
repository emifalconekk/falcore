import { beforeAll, expect, it } from 'vitest';
import type Anthropic from '@anthropic-ai/sdk';
import { MAIN_MODEL } from '../src/coach/models';
import { coachReply } from '../src/coach/reply';
import { addMessage, createThread, readMessages, textOf } from '../src/coach/thread';
import { scripted } from './helpers/coach';
import { useDb } from './helpers/db';
import { seedProfile } from './helpers/seed';

const ctx = useDb();
beforeAll(async () => { await seedProfile(ctx.db); });

const says = (text: string) => ({
  id: 'm', type: 'message', role: 'assistant', model: MAIN_MODEL, stop_reason: 'end_turn', content: [{ type: 'text', text }],
  usage: { input_tokens: 1, output_tokens: 1, cache_read_input_tokens: 0, cache_creation_input_tokens: 0 },
}) as unknown as Anthropic.Beta.Messages.BetaMessage;

it('a later question sends the same instructions and the same chat before it, so the API reads them from its cache', async () => {
  const thread = await createThread(ctx.db, 'own', 'Larga');
  const client = scripted(says('Sí.'), says('Suave.'), says('Mañana.'));
  const ask = async (question: string, today: string, time: string) => {
    await addMessage(ctx.db, thread, 'user', { blocks: [{ type: 'text', text: question }] });
    await coachReply(ctx.db, client, thread, today, 'chat', [], time);
  };
  await ask('¿Corro hoy?', '2030-03-06', '16:34');
  await ask('¿A qué ritmo?', '2030-03-06', '16:41');
  await ask('¿Y la próxima?', '2030-03-07', '08:05');
  const [first, second, third] = client.calls;
  expect(second!.system).toEqual(first!.system);
  expect(third!.system).toEqual(first!.system);
  expect(second!.messages.slice(0, 1)).toEqual(first!.messages);
  expect(third!.messages.slice(0, 3)).toEqual(second!.messages);
  expect(JSON.stringify(second!.messages.at(-1))).toContain('2030-03-06 16:41');
  expect(JSON.stringify(third!.messages.at(-1))).toContain('2030-03-07 08:05');
});

it('the chat never shows when a message was sent', async () => {
  const thread = await createThread(ctx.db, 'own', 'Corta');
  await addMessage(ctx.db, thread, 'user', { blocks: [{ type: 'text', text: '¿Corro hoy?' }] });
  await coachReply(ctx.db, scripted(says('Sí.')), thread, '2030-03-06', 'chat', [], '16:34');
  expect(textOf((await readMessages(ctx.db, thread))[0]!.stored.blocks)).toBe('¿Corro hoy?');
});
