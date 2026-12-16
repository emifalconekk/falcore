import { Hono } from 'hono';
import type { AppEnv } from '../env';
import { validTodayCards } from '@panel/core';
import { readSetting, writeSetting } from '../db/profile';

export const settings = new Hono<AppEnv>()
  .get('/', async (c) => {
    const month = new Date().toISOString().slice(0, 7);
    const cost = await c.env.DB.prepare('SELECT COALESCE(SUM(usd), 0) AS usd FROM ai_costs WHERE at LIKE ?').bind(`${month}%`).first<{ usd: number }>();
    const todayCards = await readSetting<string[]>(c.env.DB, 'today_cards');
    return c.json({ aiUsdThisMonth: cost?.usd ?? 0, aiConfigured: Boolean(c.env.ANTHROPIC_API_KEY), todayCards });
  })
  .put('/today-cards', async (c) => {
    const { cards } = await c.req.json<{ cards?: unknown }>();
    if (!validTodayCards(cards)) return c.json({ error: 'invalid_cards' }, 400);
    await writeSetting(c.env.DB, 'today_cards', cards);
    return c.json({ ok: true });
  });
