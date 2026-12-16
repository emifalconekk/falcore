import { Hono } from 'hono';
import { SLEEP_GOAL_KINDS, validSleepTarget, type SleepGoalKind } from '@panel/core';
import type { AppEnv } from '../env';
import { sleepGoals } from '../db/sleep-goals';

const isKind = (kind: string): kind is SleepGoalKind => (SLEEP_GOAL_KINDS as readonly string[]).includes(kind);

export const sleepGoalRoutes = new Hono<AppEnv>()
  .get('/', async (c) => c.json(await sleepGoals(c.env.DB)))
  .put('/:kind', async (c) => {
    const kind = c.req.param('kind');
    const { target } = await c.req.json<{ target?: unknown }>();
    if (!isKind(kind) || !validSleepTarget(kind, target)) return c.json({ error: 'invalid_sleep_goal' }, 400);
    await c.env.DB.prepare('INSERT INTO sleep_goals (kind, target) VALUES (?, ?) ON CONFLICT (kind) DO UPDATE SET target = excluded.target')
      .bind(kind, JSON.stringify(target)).run();
    return c.json({ kind, target });
  })
  .delete('/:kind', async (c) => {
    const result = await c.env.DB.prepare('DELETE FROM sleep_goals WHERE kind = ?').bind(c.req.param('kind')).run();
    return result.meta.changes ? c.json({ ok: true }) : c.json({ error: 'not_found' }, 404);
  });
