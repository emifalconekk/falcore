// Which tiles of streets the view needs, and the ones already on the phone.
import type { Point, Size, View } from './view';

export type TileId = { z: number; x: number; y: number };
export type RoadKind = 'path' | 'minor' | 'major';
export type StreetName = { text: string; /** The longest straight stretch, in world units. */ from: Point; to: Point; major: boolean };
/** Shapes go from 0 to 1 across the tile. */
export type Tile = TileId & {
  water: Path2D; green: Path2D; buildings: Path2D; roads: Record<RoadKind, Path2D>;
  streets: StreetName[]; places: { text: string; at: Point; kind: 'town' | 'suburb' }[];
};

const MAX_ZOOM = 14;
const NARROWEST_PX = 256;
const KEPT_TILES = 60;
const WAIT_MS = 10_000;

const keyOf = ({ z, x, y }: TileId) => `${z}/${x}/${y}`;

export function tilesIn(view: View, size: Size): TileId[] {
  const z = Math.min(MAX_ZOOM, Math.max(0, Math.floor(Math.log2(view.scale / NARROWEST_PX))));
  const count = 2 ** z;
  const range = (middle: number, px: number) => {
    const half = px / 2 / view.scale;
    const [first, last] = [middle - half, middle + half].map((v) => Math.min(count - 1, Math.max(0, Math.floor((v + 0.5) * count))));
    return Array.from({ length: last! - first! + 1 }, (_, i) => first! + i);
  };
  return range(view.y, size.height).flatMap((y) => range(view.x, size.width).map((x) => ({ z, x, y })));
}

const kept = new Map<string, Tile>();
const asked = new Set<string>();

/** Resolves to true when the tile is new on the phone. One that fails is asked for again when the map moves. */
export async function bringTile(id: TileId): Promise<boolean> {
  const key = keyOf(id);
  if (kept.has(key) || asked.has(key)) return false;
  asked.add(key);
  try {
    const [response, { readTile }] = await Promise.all([fetch(`/api/map/tiles/${key}`, { signal: AbortSignal.timeout(WAIT_MS) }), import('./readTile')]);
    if (!response.ok) return false;
    kept.set(key, readTile(await response.arrayBuffer(), id));
    if (kept.size > KEPT_TILES) kept.delete(kept.keys().next().value!);
    return true;
  } catch {
    return false; // Without signal there are no streets, only the routes.
  } finally {
    asked.delete(key);
  }
}

/** What there is to draw: under each tile still on its way, the bigger one that covers it. */
export function keptTiles(ids: TileId[]): Tile[] {
  const found = new Map<string, Tile>();
  for (const id of ids) {
    for (let { z, x, y } = id; z >= 0; [z, x, y] = [z - 1, x >> 1, y >> 1]) {
      const tile = kept.get(keyOf({ z, x, y }));
      if (!tile) continue;
      found.set(keyOf(tile), tile);
      break;
    }
  }
  return [...found.values()].sort((a, b) => a.z - b.z);
}
