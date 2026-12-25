// Access for the iPhone widgets, which can only read Today: Scriptable gets its token from the PWA; the native app trades a code for one.
import { Hono } from 'hono';
import { localDate, localTime } from '../dates';
import { createNativeKey, disconnectNative, nativeConnected, spendCode, validNativeToken } from '../db/native-keys';
import type { AppEnv } from '../env';
import { bearerToken } from '../secrets';
import { buildToday } from '../views/today';

export const native = new Hono<AppEnv>()
  .get('/', async (c) => c.json({ connected: await nativeConnected(c.env.DB) }))
  .post('/code', async (c) => c.json({ code: await createNativeKey(c.env.DB, 'code') }))
  // For Scriptable: its code is pasted by hand, so it carries the key instead of a five-minute pairing code.
  .post('/token', async (c) => c.json({ token: await createNativeKey(c.env.DB, 'token') }))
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
