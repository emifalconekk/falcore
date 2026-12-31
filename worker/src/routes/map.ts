import { Hono } from 'hono';
import { localDate } from '../dates';
import type { AppEnv } from '../env';
import { isTile, streetTile } from '../street-tiles';
import { mcpCaller } from '../sync/mcp-client';
import { logged } from '../sync/run';
import { syncRunTracks } from '../sync/run-tracks';
import { buildRunMap, runTracks } from '../views/run-map';

export const map = new Hono<AppEnv>()
  .get('/', async (c) => c.json(await buildRunMap(c.env.DB, localDate(c.env.TIMEZONE))))
  .get('/tracks', async (c) => c.json(await runTracks(c.env.DB)))
  // A few more routes from Garmin, for the open map: each call has its own allowance of requests, a longer sync would run out.
  .post('/tracks', async (c) => {
    const { DB, GARMIN_URL, GARMIN_KEY, TIMEZONE } = c.env;
    if (!GARMIN_URL || !GARMIN_KEY) return c.json({ error: 'garmin_not_configured' }, 503);
    await logged(DB, 'run_tracks', () => syncRunTracks(DB, mcpCaller(GARMIN_URL, GARMIN_KEY)));
    return c.json({ pending: (await buildRunMap(DB, localDate(TIMEZONE))).pending });
  })
  .get('/tiles/:z/:x/:y', async (c) => {
    const [z, x, y] = [Number(c.req.param('z')), Number(c.req.param('x')), Number(c.req.param('y'))];
    if (!isTile(z, x, y)) return c.json({ error: 'invalid_tile' }, 400);
    return streetTile(z, x, y).catch(() => c.json({ error: 'no_streets' }, 502));
  });
