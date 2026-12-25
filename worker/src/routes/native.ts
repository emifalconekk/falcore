// Access for the native companion app: the PWA makes a code, the app trades it for a read-only token.
import { Hono } from 'hono';
import { localDate, localTime } from '../dates';
import { createNativeKey, disconnectNative, nativeConnected, spendCode, validNativeToken } from '../db/native-keys';
import type { AppEnv } from '../env';
import { bearerToken } from '../secrets';
import { buildToday } from '../views/today';

export const native = new Hono<AppEnv>()
  .get('/', async (c) => c.json({ connected: await nativeConnected(c.env.DB) }))
  .post('/code', async (c) => c.json({ code: await createNativeKey(c.env.DB, 'code') }))
  .delete('/', async (c) => {
    await disconnectNative(c.env.DB);
    return c.json({ ok: true });
  })
  .post('/pair', async (c) => {
    const { code } = await c.req.json<{ code?: unknown }>().catch(() => ({ code: undefined }));
    if (typeof code !== 'string' || !(await spendCode(c.env.DB, code))) return c.json({ error: 'wrong_code' }, 401);
    return c.json({ token: await createNativeKey(c.env.DB, 'token') });
  })
  .get('/today', async (c) => {
    const token = bearerToken(c.req.header('Authorization'));
    if (!token || !(await validNativeToken(c.env.DB, token))) return c.json({ error: 'unauthorized' }, 401);
    return c.json(await buildToday(c.env.DB, localDate(c.env.TIMEZONE), localTime(c.env.TIMEZONE)));
  });
