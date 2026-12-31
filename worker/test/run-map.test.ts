import { beforeAll, describe, expect, it } from 'vitest';
import { unpackTrack, type RunMapView } from '@panel/core';
import app from '../src/index';
import { createSession } from '../src/auth';
import { createNativeKey } from '../src/db/native-keys';
import { dailyBackup } from '../src/sync/backup';
import type { ToolCaller } from '../src/sync/mcp-client';
import { syncRunTracks } from '../src/sync/run-tracks';
import { useDb } from './helpers/db';
import { run, seedActivities } from './helpers/seed';

const ctx = useDb();
const env = () => ({ DB: ctx.db, APP_VERSION: 'dev', TIMEZONE: 'America/Montevideo' });
let cookie = '';
const get = (path: string, headers: Record<string, string> = { Cookie: cookie }) => app.request(`/api${path}`, { headers }, env());

// Invented route: 200 m north in the middle of the ocean.
const polyline = Array.from({ length: 21 }, (_, i) => ({ lat: -40 + (i * 10) / 111_320, lon: -30, time: 1_900_000_000_000 + i * 4000 }));
const asked: string[] = [];
const call = (async (name: string, args: { path: string }) => {
  asked.push(`${name} ${args.path}`);
  if (args.path.includes('/206/')) throw new Error('Garmin: HTTP 500');
  return { geoPolylineDTO: args.path.includes('/203/') ? null : { polyline } };
}) as unknown as ToolCaller;

beforeAll(async () => {
  cookie = `panel_session=${await createSession(ctx.db)}`;
  await seedActivities(ctx.db, [
    run('201', '2030-03-05', { name: 'Puerto Sur - Umbral', laps: '[]', hr_samples: JSON.stringify([{ t: 0, hr: 130, speed: 2.5 }]), elevation_gain: 30 }),
    run('202', '2030-03-04', { surface: 'treadmill', distance_m: 5000, laps: '[]' }),
    run('203', '2030-03-03', { name: 'Sin GPS', laps: '[]' }),
    run('204', '2030-03-02'), // its heart rate has not arrived yet
    run('206', '2030-03-06', { laps: '[]' }),
  ]);
});

describe('the map of the runs', () => {
  it('the sync asks for the route of each street run once, and one that fails does not hold back the others', async () => {
    await expect(syncRunTracks(ctx.db, call)).rejects.toThrow('Garmin: HTTP 500');
    expect(asked.map((a) => a.split('/')[3])).toEqual(['206', '201', '203']);
    asked.length = 0;
    await expect(syncRunTracks(ctx.db, call)).rejects.toThrow();
    expect(asked.map((a) => a.split('/')[3])).toEqual(['206']);
  });

  it('says where each run was, which ones are missing, and never the whole route', async () => {
    const view = (await (await get('/map')).json()) as RunMapView;
    expect(view.runs.find((r) => r.id === '201')).toEqual({ id: '201', date: '2030-03-05', name: 'Puerto Sur - Umbral', surface: 'street', km: 6, seconds: 2400, avgHr: 140, gain: 30, at: [-40, -30] });
    expect(view.runs.find((r) => r.id === '202')).toMatchObject({ surface: 'treadmill', km: 5, at: null });
    expect(view.runs.find((r) => r.id === '203')).toMatchObject({ at: null });
    expect(view.pending).toBe(2);
    expect(JSON.stringify(view)).not.toContain('track');
  });

  it('gives the routes apart, with their heart rate', async () => {
    const tracks = (await (await get('/map/tracks')).json()) as Record<string, number[]>;
    expect(Object.keys(tracks)).toEqual(['201']);
    expect(unpackTrack(tracks['201']!)).toEqual([{ lat: -40, lon: -30, t: 0, hr: 130 }, { lat: expect.closeTo(-39.9982, 4), lon: -30, t: 80, hr: 130 }]);
  });

  it('needs the session: without it, or with the key of the widgets, there are no routes', async () => {
    const key = { Authorization: `Bearer ${await createNativeKey(ctx.db, 'token')}` };
    for (const path of ['/map', '/map/tracks']) {
      expect((await get(path, {})).status).toBe(401);
      expect((await get(path, key)).status).toBe(401);
    }
    expect(JSON.stringify(await (await get('/native/today', key)).json())).not.toContain('-39.99');
  });

  it('the daily copy keeps the routes', async () => {
    let saved = '';
    const kv = { get: async () => null, put: async (_: string, value: string) => { saved = value; } } as unknown as KVNamespace;
    await dailyBackup(ctx.db, kv, '2030-03-06');
    expect((JSON.parse(saved) as { tables: { run_tracks: unknown[] } }).tables.run_tracks).toHaveLength(2);
  });
});
