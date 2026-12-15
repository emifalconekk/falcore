import { openingFor } from '../coach/topics';
import { Hono } from 'hono';
import { coachClient } from '../coach/client';
import { CoachUnavailable, coachReply } from '../coach/reply';
import { addMessage, createThread, readMessages, textOf } from '../coach/thread';
import { weeklySummary } from '../coach/automatic';
import { localDate, isDate } from '../dates';
import type { AppEnv } from '../env';
import type { PlanRow, ThreadRow } from '../db/rows';

const KIND = { own: 'free', workout: 'run', week: 'week' } as const;
const MAX_MESSAGE = 4000;

function unavailable(error: unknown) {
  return error instanceof CoachUnavailable ? 'budget' : 'error';
}

export const threads = new Hono<AppEnv>()
  .get('/', async (c) => {
    const { results } = await c.env.DB.prepare('SELECT * FROM threads ORDER BY updated_at DESC LIMIT 100').all<ThreadRow>();
    return c.json(results.map((t) => ({ id: t.id, title: t.title, kind: KIND[t.kind], updatedAt: t.updated_at, unread: Boolean(t.unread), preview: null })));
  })
  .post('/', async (c) => {
    const client = coachClient(c.env);
    if (!client) return c.json({ error: 'ai_not_configured' }, 503);
    const body = await c.req.json<{ kind?: string; weekStart?: unknown; sessionId?: unknown; request?: unknown }>();
    const today = localDate(c.env.TIMEZONE);
    if (body.kind === 'week' && isDate(body.weekStart)) {
      const existing = await c.env.DB.prepare("SELECT id FROM threads WHERE kind = 'week' AND ref = ?").bind(body.weekStart).first<{ id: string }>();
      const id = existing?.id ?? (await weeklySummary(c.env.DB, client, body.weekStart).catch(() => null));
      return id ? c.json({ id }) : c.json({ error: 'not_available' }, 503);
    }
    let title = 'Charla';
    let opening: string | null = null;
    if (typeof body.sessionId === 'string') {
      const session = await c.env.DB.prepare('SELECT * FROM plan_sessions WHERE id = ?').bind(body.sessionId).first<PlanRow>();
      if (session) {
        title = session.title;
        opening = `Quiero hablar de la sesión planificada ${session.id} del ${session.date}: "${session.title}".`;
      }
    } else {
      const topic = openingFor(body.request);
      if (topic) ({ title, text: opening } = topic);
    }
    const id = await createThread(c.env.DB, 'own', title);
    if (opening) {
      await addMessage(c.env.DB, id, 'user', { blocks: [{ type: 'text', text: opening }] });
      await coachReply(c.env.DB, client, id, today, 'chat').catch(() => undefined);
    }
    return c.json({ id }, 201);
  })
  .get('/:id', async (c) => {
    const thread = await c.env.DB.prepare('SELECT * FROM threads WHERE id = ?').bind(c.req.param('id')).first<ThreadRow>();
    if (!thread) return c.json({ error: 'not_found' }, 404);
    await c.env.DB.prepare('UPDATE threads SET unread = 0 WHERE id = ?').bind(thread.id).run();
    const messages = (await readMessages(c.env.DB, thread.id))
      .filter((m) => !m.stored.hidden)
      .map((m) => ({ id: m.id, role: m.role, text: textOf(m.stored.blocks), at: m.created_at }))
      .filter((m) => m.text);
    return c.json({ id: thread.id, title: thread.title, messages });
  })
  .post('/:id/messages', async (c) => {
    const client = coachClient(c.env);
    if (!client) return c.json({ error: 'ai_not_configured' }, 503);
    const id = c.req.param('id');
    if (!(await c.env.DB.prepare('SELECT 1 FROM threads WHERE id = ?').bind(id).first())) return c.json({ error: 'not_found' }, 404);
    const { text } = await c.req.json<{ text?: unknown }>();
    if (typeof text !== 'string' || !text.trim() || text.length > MAX_MESSAGE) return c.json({ error: 'invalid_message' }, 400);
    await addMessage(c.env.DB, id, 'user', { blocks: [{ type: 'text', text: text.trim() }] });
    try {
      return c.json({ text: await coachReply(c.env.DB, client, id, localDate(c.env.TIMEZONE), 'chat') });
    } catch (error) {
      return c.json({ error: unavailable(error) }, error instanceof CoachUnavailable ? 429 : 502);
    }
  });
