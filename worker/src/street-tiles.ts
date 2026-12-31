// The streets under the heat map, from OpenFreeMap. They come through here so the map service never sees the phone, only the number of a tile.
const SERVICE = 'https://tiles.openfreemap.org/planet';
const DAY_S = 86_400;
/** Farther in, the phone draws this same tile bigger. */
const MAX_ZOOM = 14;

export function isTile(z: number, x: number, y: number): boolean {
  return Number.isInteger(z) && z >= 0 && z <= MAX_ZOOM && [x, y].every((n) => Number.isInteger(n) && n >= 0 && n < 2 ** z);
}

async function cached(url: string, seconds: number): Promise<Response> {
  const response = await fetch(url, { cf: { cacheEverything: true, cacheTtl: seconds } });
  if (!response.ok) throw new Error(`Map service: HTTP ${response.status}`);
  return response;
}

export async function streetTile(z: number, x: number, y: number): Promise<Response> {
  // Every week the tiles move to a new address, which this one gives.
  const { tiles } = await (await cached(SERVICE, DAY_S / 24)).json<{ tiles: [string] }>();
  const tile = await cached(tiles[0].replace('{z}', `${z}`).replace('{x}', `${x}`).replace('{y}', `${y}`), 30 * DAY_S);
  // The general type of these files: Cloudflare compresses it on the way to the phone, the exact one it does not.
  return new Response(tile.body, { headers: { 'Content-Type': 'application/x-protobuf', 'Cache-Control': `private, max-age=${30 * DAY_S}` } });
}
