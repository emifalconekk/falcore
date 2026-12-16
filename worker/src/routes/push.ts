import { Hono } from 'hono';
import type { AppEnv } from '../env';
import { forgetSubscription, latestNotice, saveSubscription, type PushSubscriptionJson } from '../db/push';

const isSubscription = (s: unknown): s is PushSubscriptionJson => {
  const x = s as PushSubscriptionJson | null;
  return typeof x?.endpoint === 'string' && x.endpoint.startsWith('https://') && typeof x.keys?.p256dh === 'string' && typeof x.keys?.auth === 'string';
};

export const push = new Hono<AppEnv>()
  .get('/key', (c) => c.json({ publicKey: c.env.VAPID_PUBLIC_KEY ?? null }))
  .post('/subscription', async (c) => {
    const body = await c.req.json<unknown>();
    if (!isSubscription(body)) return c.json({ error: 'invalid_subscription' }, 400);
    await saveSubscription(c.env.DB, body);
    return c.json({ ok: true });
  })
  .delete('/subscription', async (c) => {
    const { endpoint } = await c.req.json<{ endpoint?: unknown }>();
    if (typeof endpoint === 'string') await forgetSubscription(c.env.DB, endpoint);
    return c.json({ ok: true });
  })
  // The push carries nothing; the phone reads what to show from here.
  .get('/latest', async (c) => {
    const notice = await latestNotice(c.env.DB);
    return notice ? c.json(notice) : c.json({ error: 'not_found' }, 404);
  });
