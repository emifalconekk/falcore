import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createSession } from '../src/auth';
import app from '../src/index';
import { logCost } from '../src/coach/models';
import { createThread } from '../src/coach/thread';
import { buildAiSpend } from '../src/views/ai-spend';
import { freshDb } from './helpers/db';

let ctx: Awaited<ReturnType<typeof freshDb>>;
const cost = (at: string, purpose: string, usd: number, threadId: string | null) =>
  ctx.db.prepare('INSERT INTO ai_costs (at, model, purpose, input_tokens, output_tokens, cache_read_tokens, cache_write_tokens, usd, thread_id) VALUES (?, ?, ?, 0, 0, 0, 0, ?, ?)')
    .bind(at, 'm', purpose, usd, threadId).run();

let longChat = '';
let shortChat = '';
beforeAll(async () => {
  ctx = await freshDb();
  longChat = await createThread(ctx.db, 'own', 'Cómo encarar la larga');
  shortChat = await createThread(ctx.db, 'own', 'Dolor de gemelo');
  await cost('2030-03-01T10:00:00Z', 'chat', 0.5, longChat);
  await cost('2030-03-01T10:01:00Z', 'title', 0.01, longChat);
  await cost('2030-03-03T09:00:00Z', 'run_analysis', 0.3, null);
  await cost('2030-03-05T20:00:00Z', 'chat', 0.19, shortChat);
  await cost('2030-02-27T20:00:00Z', 'chat', 9, shortChat); // last month
});
afterAll(async () => { await ctx.dispose(); });

describe('AI spend detail', () => {
  it('the month against the 5 USD cap, and a straight-line projection to the end of the month', async () => {
    const spend = await buildAiSpend(ctx.db, '2030-03-05');
    expect(spend.spentUsd).toBeCloseTo(1);
    expect(spend.capUsd).toBe(5);
    expect(spend.cheapFromUsd).toBe(4);
    expect(spend.projectedUsd).toBeCloseTo(1 / 5 * 31);
  });

  it('every day of the month so far, with what it cost', async () => {
    const { byDay } = await buildAiSpend(ctx.db, '2030-03-05');
    expect(byDay.map((d) => d.date)).toEqual(['2030-03-01', '2030-03-02', '2030-03-03', '2030-03-04', '2030-03-05']);
    expect(byDay.map((d) => d.usd)).toEqual([0.51, 0, 0.3, 0, 0.19]);
  });

  it('by kind: chats (titles included) and automatic analyses', async () => {
    const { byKind } = await buildAiSpend(ctx.db, '2030-03-05');
    expect(byKind.chats).toBeCloseTo(0.7);
    expect(byKind.analyses).toBeCloseTo(0.3);
  });

  it('the chats that cost the most, with their title', async () => {
    const { topChats } = await buildAiSpend(ctx.db, '2030-03-05');
    expect(topChats).toEqual([
      { threadId: longChat, title: 'Cómo encarar la larga', usd: 0.51 },
      { threadId: shortChat, title: 'Dolor de gemelo', usd: 0.19 },
    ]);
  });
});

describe('each AI call', () => {
  it('records the chat it belongs to', async () => {
    await logCost(ctx.db, 'm', 'chat', { input_tokens: 1, output_tokens: 1 }, shortChat);
    await logCost(ctx.db, 'm', 'weekly_summary', { input_tokens: 1, output_tokens: 1 });
    const rows = await ctx.db.prepare('SELECT purpose, thread_id FROM ai_costs ORDER BY id DESC LIMIT 2').all<{ purpose: string; thread_id: string | null }>();
    expect(rows.results).toEqual([{ purpose: 'weekly_summary', thread_id: null }, { purpose: 'chat', thread_id: shortChat }]);
  });
});

describe('GET /settings/ai', () => {
  it('serves the detail', async () => {
    const cookie = `panel_session=${await createSession(ctx.db)}`;
    const res = await app.request('/api/settings/ai', { headers: { Cookie: cookie } }, { DB: ctx.db, TIMEZONE: 'America/Montevideo' });
    expect(res.status).toBe(200);
    expect(await res.json()).toMatchObject({ capUsd: 5, cheapFromUsd: 4 });
  });
});
