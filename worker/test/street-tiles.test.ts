import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import app from '../src/index';
import { createSession } from '../src/auth';
import { useDb } from './helpers/db';

const ctx = useDb();
let cookie = '';
const get = (path: string, headers: Record<string, string> = { Cookie: cookie }) =>
  app.request(`/api/map/tiles/${path}`, { headers }, { DB: ctx.db, APP_VERSION: 'dev', TIMEZONE: 'America/Montevideo' });

let asked: { url: string; headers: unknown }[] = [];
function mapService(tile: () => Response) {
  asked = [];
  vi.stubGlobal('fetch', async (url: string, init?: RequestInit) => {
    asked.push({ url, headers: init?.headers });
    return url.endsWith('/planet') ? Response.json({ tiles: ['https://tiles.openfreemap.org/planet/20300301/{z}/{x}/{y}.pbf'] }) : tile();
  });
}

beforeAll(async () => {
  cookie = `panel_session=${await createSession(ctx.db)}`;
});
afterEach(() => vi.unstubAllGlobals());

describe('the streets of the map', () => {
  it('come from the map service, which gets only the number of the tile, and the phone keeps them', async () => {
    mapService(() => new Response(new Uint8Array([1, 2, 3])));
    const res = await get('13/2816/4938');
    expect([...new Uint8Array(await res.arrayBuffer())]).toEqual([1, 2, 3]);
    expect(res.headers.get('Content-Type')).toBe('application/x-protobuf');
    expect(res.headers.get('Cache-Control')).toMatch(/^private, max-age=\d{6,}$/);
    expect(asked.at(-1)).toEqual({ url: 'https://tiles.openfreemap.org/planet/20300301/13/2816/4938.pbf', headers: undefined });
  });

  it('a tile with nothing in it is empty, not an error', async () => {
    mapService(() => new Response(null, { status: 204 }));
    const res = await get('13/0/0');
    expect(res.status).toBe(200);
    expect((await res.arrayBuffer()).byteLength).toBe(0);
  });

  it('without the service there are no streets, and the phone does not keep the failure', async () => {
    mapService(() => new Response('down', { status: 500 }));
    const res = await get('13/2816/4938');
    expect(res.status).toBe(502);
    expect(res.headers.get('Cache-Control')).toBeNull();
  });

  it('only gives tiles that exist, and only with the session', async () => {
    mapService(() => new Response(new Uint8Array([1])));
    for (const path of ['15/0/0', '3/8/0', '3/0/8', '3/-1/0', '3/1.5/0', 'a/b/c']) expect((await get(path)).status).toBe(400);
    expect((await get('13/2816/4938', {})).status).toBe(401);
    expect(asked).toEqual([]);
  });
});
