import { Hono } from 'hono';
import { login, logout, me, requireSession } from './auth';
import type { AppEnv, Env } from './env';
import { goals } from './routes/goals';
import { sleepGoalRoutes } from './routes/sleep-goals';
import { map } from './routes/map';
import { memory } from './routes/memory';
import { native } from './routes/native';
import { passkey } from './routes/passkey';
import { plan } from './routes/plan';
import { push } from './routes/push';
import { screens } from './routes/screens';
import { settings } from './routes/settings';
import { weight } from './routes/weight';
import { syncAll } from './sync/run';
import { threads } from './routes/threads';

const api = new Hono<AppEnv>().basePath('/api');

api.use('*', requireSession);
api.post('/auth/login', login);
api.get('/auth/me', me);
api.post('/auth/logout', logout);
api.route('/auth/passkey', passkey);
api.get('/health', (c) => c.json({ ok: true, version: c.env.APP_VERSION }));
api.route('/', screens);
api.route('/map', map);
api.route('/native', native);
api.route('/plan', plan);
api.route('/push', push);
api.route('/goals', goals);
api.route('/sleep-goals', sleepGoalRoutes);
api.route('/memory', memory);
api.route('/settings', settings);
api.route('/weight', weight);
api.route('/threads', threads);
api.post('/sync', async (c) => c.json(await syncAll(c.env)));
api.notFound((c) => c.json({ error: 'not_found' }, 404));

async function scheduled(_event: ScheduledController, env: Env, ctx: ExecutionContext): Promise<void> {
  ctx.waitUntil(syncAll(env).then(() => undefined));
}

// Hono's app already is a fetch handler; the cron handler rides on the same default export.
export default Object.assign(api, { scheduled });
