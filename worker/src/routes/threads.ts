import { openingFor } from '../coach/topics';
import { gymNames } from '../db/gym';
import { Hono } from 'hono';
import { mondayOf } from '@panel/core';
import { threadIdFor } from '../db/queries';
import { decideAction } from '../coach/actions';
import { coachClient } from '../coach/client';
import { coachStatus } from '../coach/models';
import { CoachUnavailable, coachReply } from '../coach/reply';
import { addMessage, createThread, nameThread, NEW_CHAT_TITLE, readMessages, textOf } from '../coach/thread';
import { weeklySummary } from '../coach/automatic';
import { localDate, localTime, isDate } from '../dates';
import { rebuildMissing } from '../coach/blocks';
import type { AppEnv } from '../env';
import type { MessageRow, PlanRow, ThreadRow } from '../db/rows';

const KIND = { own: 'free', workout: 'run', week: 'week' } as const;
const MAX_MESSAGE = 4000;

function unavailable(error: unknown) {
  return error instanceof CoachUnavailable ? 'budget' : 'error';
}

export const threads = new Hono<AppEnv>()
  .get('/', async (c) => {
    // A chat with nothing visible yet (opened but never written in) stays out of the list.
    const { results } = await c.env.DB.prepare(
      "SELECT * FROM threads t WHERE EXISTS (SELECT 1 FROM messages m WHERE m.thread_id = t.id AND COALESCE(json_extract(m.content, '$.hidden'), 0) = 0) ORDER BY pinned DESC, updated_at DESC LIMIT 100",
    ).all<ThreadRow>();
    return c.json(results.map((t) => ({ id: t.id, title: t.title, kind: KIND[t.kind], updatedAt: t.updated_at, unread: Boolean(t.unread), pinned: Boolean(t.pinned), preview: null })));
  })
  .post('/', async (c) => {
    const client = coachClient(c.env);
    if (!client) return c.json({ error: 'ai_not_configured' }, 503);
    const body = await c.req.json<{ kind?: string; weekStart?: unknown; sessionId?: unknown; request?: unknown }>();
    if (body.kind === 'week' && isDate(body.weekStart)) {
      try {
        const written = await weeklySummary(c.env.DB, client, body.weekStart, localDate(c.env.TIMEZONE));
        return c.json({ id: written ?? (await threadIdFor(c.env.DB, 'week', mondayOf(body.weekStart))) });
      } catch {
        return c.json({ error: 'not_available' }, 503);
      }
    }
    let title = NEW_CHAT_TITLE;
    let topic: string | null = null;
    if (typeof body.sessionId === 'string') {
      const session = await c.env.DB.prepare('SELECT * FROM plan_sessions WHERE id = ?').bind(body.sessionId).first<PlanRow>();
      if (session) {
        title = session.title;
        topic = `la sesión planificada ${session.id} del ${session.date}: "${session.title}"`;
      }
    } else {
      const opening = openingFor(body.request, await gymNames(c.env.DB));
      if (opening) ({ title, text: topic } = opening);
    }
    const id = await createThread(c.env.DB, 'own', title);
    // The chat opens empty; the coach reads the topic with the athlete's first question.
    if (topic) await addMessage(c.env.DB, id, 'user', { blocks: [{ type: 'text', text: `[Chat abierto desde el panel sobre: ${topic}]` }], hidden: true });
    return c.json({ id }, 201);
  })
  .put('/:id/pin', async (c) => {
    const { pinned } = await c.req.json<{ pinned?: unknown }>();
    if (typeof pinned !== 'boolean') return c.json({ error: 'invalid_pin' }, 400);
    const result = await c.env.DB.prepare('UPDATE threads SET pinned = ? WHERE id = ?').bind(pinned ? 1 : 0, c.req.param('id')).run();
    return result.meta.changes ? c.json({ ok: true }) : c.json({ error: 'not_found' }, 404);
  })
  .delete('/:id', async (c) => {
    const id = c.req.param('id');
    const [, thread] = await c.env.DB.batch([
      c.env.DB.prepare('DELETE FROM messages WHERE thread_id = ?').bind(id),
      c.env.DB.prepare('DELETE FROM threads WHERE id = ?').bind(id),
    ]);
    return thread!.meta.changes ? c.json({ ok: true }) : c.json({ error: 'not_found' }, 404);
  })
  .get('/:id', async (c) => {
    const thread = await c.env.DB.prepare('SELECT * FROM threads WHERE id = ?').bind(c.req.param('id')).first<ThreadRow>();
    if (!thread) return c.json({ error: 'not_found' }, 404);
    await c.env.DB.prepare('UPDATE threads SET unread = 0 WHERE id = ?').bind(thread.id).run();
    const today = localDate(c.env.TIMEZONE);
    const stored = await Promise.all(
      (await readMessages(c.env.DB, thread.id)).filter((m) => !m.stored.hidden).map(async (m) => {
        const rebuilt = m.stored.view && (await rebuildMissing(c.env.DB, m.stored.view, today));
        if (!rebuilt) return m;
        const fresh = { ...m.stored, view: rebuilt };
        await c.env.DB.prepare('UPDATE messages SET content = ? WHERE id = ?').bind(JSON.stringify(fresh), m.id).run();
        return { ...m, stored: fresh };
      }),
    );
    const messages = stored
      .map((m) => {
        const text = textOf(m.stored.blocks);
        return { id: m.id, role: m.role, text, parts: m.stored.view ?? (text ? [{ kind: 'text' as const, text }] : []), at: m.created_at };
      })
      .filter((m) => m.parts.length);
    const coach = await coachStatus(c.env.DB, Boolean(coachClient(c.env)));
    return c.json({ id: thread.id, title: thread.title, messages, coach });
  })
  .post('/:id/messages/:messageId/actions/:index', async (c) => {
    const { decision } = await c.req.json<{ decision?: unknown }>();
    if (decision !== 'apply' && decision !== 'dismiss') return c.json({ error: 'invalid_decision' }, 400);
    const message = await c.env.DB.prepare("SELECT * FROM messages WHERE id = ? AND thread_id = ? AND role = 'assistant'")
      .bind(Number(c.req.param('messageId')), c.req.param('id')).first<MessageRow>();
    const state = message && (await decideAction(c.env, message, Number(c.req.param('index')), decision));
    return state ? c.json({ state }) : c.json({ error: 'not_found' }, 404);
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
      const text = await coachReply(c.env.DB, client, id, localDate(c.env.TIMEZONE), 'chat', [], localTime(c.env.TIMEZONE));
      await nameThread(c.env.DB, client, id).catch(() => undefined);
      return c.json({ text });
    } catch (error) {
      console.error('coach reply failed', error);
      return c.json({ error: unavailable(error) }, error instanceof CoachUnavailable ? 429 : 502);
    }
  });
