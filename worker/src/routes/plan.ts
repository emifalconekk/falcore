import { Hono } from 'hono';
import { isDate, localDate } from '../dates';
import type { AppEnv } from '../env';
import { readProfile } from '../db/profile';
import { moveCheckFor, moveSession } from '../db/plan-moves';
import type { PlanRow } from '../db/rows';
import { mcpCaller } from '../sync/mcp-client';
import { replaceOnWatch } from '../sync/watch';

export const plan = new Hono<AppEnv>()
  .post('/sessions/:id/watch', async (c) => {
    if (!c.env.GARMIN_URL || !c.env.GARMIN_KEY) return c.json({ error: 'garmin_not_configured' }, 503);
    const { surface } = await c.req.json<{ surface?: unknown }>();
    if (surface !== 'street' && surface !== 'treadmill') return c.json({ error: 'invalid_surface' }, 400);
    const row = await c.env.DB.prepare('SELECT * FROM plan_sessions WHERE id = ?').bind(c.req.param('id')).first<PlanRow>();
    if (!row) return c.json({ error: 'not_found' }, 404);
    try {
      const workoutId = await replaceOnWatch(c.env.DB, mcpCaller(c.env.GARMIN_URL, c.env.GARMIN_KEY), row, await readProfile(c.env.DB), surface);
      return c.json({ workoutId });
    } catch {
      return c.json({ error: 'garmin_failed' }, 502);
    }
  })
  .put('/sessions/:id/date', async (c) => {
    const { date: target } = await c.req.json<{ date?: unknown }>();
    if (!isDate(target)) return c.json({ error: 'invalid_date' }, 400);
    const run = await c.env.DB.prepare('SELECT * FROM plan_sessions WHERE id = ?').bind(c.req.param('id')).first<PlanRow>();
    if (!run) return c.json({ error: 'not_found' }, 404);
    const check = await moveCheckFor(c.env.DB, run, target, localDate(c.env.TIMEZONE));
    if (!check.ok) return c.json({ error: 'rule', reason: check.reason }, 409);
    await moveSession(c.env.DB, run, target);
    return c.json({ ok: true });
  });
