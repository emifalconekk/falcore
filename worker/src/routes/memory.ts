import { Hono } from 'hono';
import type { MemoryItem } from '@panel/core';
import { absorbCoachContext } from '../db/memory';
import type { AppEnv } from '../env';

type Row = { id: number; category: string; text: string; source: 'ai' | 'emilio'; updated_at: string };
const MAX_TEXT = 500;

const toItem = (r: Row): MemoryItem => ({ id: r.id, category: r.category, text: r.text, source: r.source, updatedAt: r.updated_at });

function validText(text: unknown): text is string {
  return typeof text === 'string' && text.trim().length > 0 && text.length <= MAX_TEXT;
}

export const memory = new Hono<AppEnv>()
  .get('/', async (c) => {
    await absorbCoachContext(c.env.DB);
    const { results } = await c.env.DB.prepare('SELECT * FROM memory ORDER BY category, updated_at DESC').all<Row>();
    return c.json(results.map(toItem));
  })
  .post('/', async (c) => {
    const { category, text } = await c.req.json<{ category?: unknown; text?: unknown }>();
    if (!validText(text) || typeof category !== 'string' || !category.trim()) return c.json({ error: 'invalid_memory' }, 400);
    const now = new Date().toISOString();
    const row = await c.env.DB
      .prepare("INSERT INTO memory (category, text, source, created_at, updated_at) VALUES (?, ?, 'emilio', ?, ?) RETURNING *")
      .bind(category.trim(), text.trim(), now, now)
      .first<Row>();
    return c.json(toItem(row!), 201);
  })
  .put('/:id', async (c) => {
    const { text } = await c.req.json<{ text?: unknown }>();
    if (!validText(text)) return c.json({ error: 'invalid_memory' }, 400);
    const row = await c.env.DB
      .prepare('UPDATE memory SET text = ?, updated_at = ? WHERE id = ? RETURNING *')
      .bind(text.trim(), new Date().toISOString(), Number(c.req.param('id')))
      .first<Row>();
    return row ? c.json(toItem(row)) : c.json({ error: 'not_found' }, 404);
  })
  .delete('/:id', async (c) => {
    const result = await c.env.DB.prepare('DELETE FROM memory WHERE id = ?').bind(Number(c.req.param('id'))).run();
    return result.meta.changes ? c.json({ ok: true }) : c.json({ error: 'not_found' }, 404);
  });
