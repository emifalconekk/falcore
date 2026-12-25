import { Hono } from 'hono';
import { isDate, localDate } from '../dates';
import type { AppEnv } from '../env';
import { bearerToken, sameSecret } from '../secrets';

const MIN_KG = 30;
const MAX_KG = 250;

/** Called by the iOS Shortcut with its own bearer token (it cannot use a passkey). */
export const weight = new Hono<AppEnv>().post('/', async (c) => {
  const expected = c.env.WEIGHT_TOKEN;
  const given = bearerToken(c.req.header('Authorization'));
  if (!expected || !given || !(await sameSecret(given, expected))) return c.json({ error: 'unauthorized' }, 401);
  const body = await c.req.json<{ kg?: unknown; date?: unknown }>().catch(() => ({}) as { kg?: unknown; date?: unknown });
  const kg = typeof body.kg === 'string' ? Number(body.kg.replace(',', '.')) : body.kg;
  if (typeof kg !== 'number' || !Number.isFinite(kg) || kg < MIN_KG || kg > MAX_KG) return c.json({ error: 'invalid_weight' }, 400);
  const date = isDate(body.date) ? body.date : localDate(c.env.TIMEZONE);
  await c.env.DB.prepare('INSERT INTO weights (date, kg) VALUES (?, ?) ON CONFLICT (date) DO UPDATE SET kg = excluded.kg').bind(date, kg).run();
  return c.json({ ok: true, date, kg });
});
