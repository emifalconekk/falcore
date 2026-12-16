// Prompt evaluation: asks the real coach natural questions and checks it brings the card that fits.
// Runs only with ANTHROPIC_API_KEY set (costs a few cents); `npm run check` skips it.
import { addDays, type ChatPart } from '@panel/core';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { coachClient } from '../src/coach/client';
import { coachReply } from '../src/coach/reply';
import { addMessage, createThread, readMessages } from '../src/coach/thread';
import { writeSetting } from '../src/db/profile';
import type { Env } from '../src/env';
import { freshDb } from './helpers/db';
import { day, run, seedActivities, seedDays, seedProfile } from './helpers/seed';

const KEY = process.env.ANTHROPIC_API_KEY;
const TODAY = '2030-03-13';

let ctx: Awaited<ReturnType<typeof freshDb>>;
beforeAll(async () => {
  ctx = await freshDb();
  await seedProfile(ctx.db);
  const dates = Array.from({ length: 42 }, (_, i) => addDays(TODAY, -i));
  await seedDays(ctx.db, dates.map((d, i) => day(d, { sleep_score: 70 + (i % 15), hrv_last_night: 60 + (i % 9) })));
  await seedActivities(ctx.db, dates.filter((_, i) => i % 2 === 0).map((d, i) => run(`e${i}`, d, { distance_m: 6000 + i * 150, duration_s: 2100 + i * 40 })));
  await writeSetting(ctx.db, 'forecast', Array.from({ length: 7 * 24 }, (_, i) => ({ time: `${addDays(TODAY, Math.floor(i / 24))}T${String(i % 24).padStart(2, '0')}:00`, tempC: 14 + (i % 24) / 2, dewC: 10, precipProb: 0 })));
});
afterAll(async () => { await ctx.dispose(); });

async function cardsFor(question: string): Promise<string[]> {
  const client = coachClient({ ANTHROPIC_API_KEY: KEY } as Env)!;
  const thread = await createThread(ctx.db, 'own', 'Eval');
  await addMessage(ctx.db, thread, 'user', { blocks: [{ type: 'text', text: question }] });
  await coachReply(ctx.db, client, thread, TODAY, 'eval', [], '10:00');
  const view = (await readMessages(ctx.db, thread)).at(-1)!.stored.view ?? [];
  return view.filter((p): p is Extract<ChatPart, { kind: 'block' }> => p.kind === 'block').map((p) => p.block.type);
}

describe.skipIf(!KEY)('the coach brings cards to natural questions', () => {
  it('weather this week → forecast', async () => { expect(await cardsFor('¿Cómo viene el tiempo esta semana?')).toContain('forecast'); }, 120_000);
  it('am I overloading → trend', async () => { expect(await cardsFor('¿Estoy cargando de más?')).toContain('trend'); }, 120_000);
  it('how was last week → week', async () => { expect(await cardsFor('¿Cómo me fue la semana pasada?')).toContain('week'); }, 120_000);
});
