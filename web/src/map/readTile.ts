// From the bytes of the map service to shapes ready to paint. Apart, so its two libraries load only with the streets.
import { VectorTile, type VectorTileFeature } from '@mapbox/vector-tile';
import { PbfReader } from 'pbf';
import type { RoadKind, StreetName, Tile, TileId } from './tiles';
import type { Point } from './view';

const MAJOR = new Set(['motorway', 'trunk', 'primary', 'secondary']);
const MINOR = new Set(['tertiary', 'minor', 'service', 'busway']);
const PATHS = new Set(['path', 'track']);
const GREEN = new Set(['grass', 'wood', 'park', 'cemetery', 'pitch', 'stadium', 'golf_course']);
const TOWNS = new Set(['city', 'town', 'village']);
/** A name sits on a stretch that turns less than this. */
const STRAIGHT_RAD = 0.2;

const roadKind = (kind: string): RoadKind | null => (MAJOR.has(kind) ? 'major' : MINOR.has(kind) ? 'minor' : PATHS.has(kind) ? 'path' : null);
const gap = (a: Point, b: Point) => Math.hypot(b.x - a.x, b.y - a.y);

/** The ends of the longest stretch that a word can follow. */
export function longestStraight(line: Point[]): [Point, Point] {
  let best: [Point, Point] = [line[0]!, line[0]!];
  for (let i = 0; i < line.length - 1; i += 1) {
    const heading = Math.atan2(line[i + 1]!.y - line[i]!.y, line[i + 1]!.x - line[i]!.x);
    let end = i + 1;
    while (end < line.length - 1) {
      const turn = Math.atan2(line[end + 1]!.y - line[end]!.y, line[end + 1]!.x - line[end]!.x) - heading;
      if (Math.abs(Math.atan2(Math.sin(turn), Math.cos(turn))) > STRAIGHT_RAD) break;
      end += 1;
    }
    if (gap(line[i]!, line[end]!) > gap(...best)) best = [line[i]!, line[end]!];
  }
  return best;
}

function trace(path: Path2D, feature: VectorTileFeature, closed: boolean): void {
  for (const line of feature.loadGeometry()) {
    line.forEach((p, i) => (i ? path.lineTo(p.x / feature.extent, p.y / feature.extent) : path.moveTo(p.x / feature.extent, p.y / feature.extent)));
    if (closed) path.closePath();
  }
}

export function readTile(bytes: ArrayBuffer, id: TileId): Tile {
  const { layers } = new VectorTile(new PbfReader(bytes));
  const tile: Tile = { ...id, water: new Path2D(), green: new Path2D(), buildings: new Path2D(), roads: { path: new Path2D(), minor: new Path2D(), major: new Path2D() }, streets: [], places: [] };
  const each = (name: string, use: (feature: VectorTileFeature, kind: string, text: string) => void) => {
    const layer = layers[name];
    for (let i = 0; i < (layer?.length ?? 0); i += 1) {
      const feature = layer!.feature(i);
      use(feature, String(feature.properties.class ?? ''), String(feature.properties.name ?? ''));
    }
  };
  const count = 2 ** id.z;
  const world = (p: Point, extent: number): Point => ({ x: (id.x + p.x / extent) / count - 0.5, y: (id.y + p.y / extent) / count - 0.5 });

  each('water', (f) => trace(tile.water, f, true));
  for (const layer of ['landcover', 'landuse']) each(layer, (f, kind) => GREEN.has(kind) && trace(tile.green, f, true));
  each('building', (f) => trace(tile.buildings, f, true));
  each('transportation', (f, kind) => {
    const road = roadKind(kind);
    // Squares and piers are areas: only lines are roads.
    if (road && f.type === 2) trace(tile.roads[road], f, false);
  });
  const longest = new Map<string, StreetName>();
  each('transportation_name', (f, kind, text) => {
    if (!text || !roadKind(kind)) return;
    for (const line of f.loadGeometry()) {
      const [from, to] = longestStraight(line).map((p) => world(p, f.extent)) as [Point, Point];
      const before = longest.get(text);
      if (!before || gap(from, to) > gap(before.from, before.to)) longest.set(text, { text, from, to, major: MAJOR.has(kind) });
    }
  });
  tile.streets = [...longest.values()];
  each('place', (f, kind, text) => {
    const at = f.loadGeometry()[0]?.[0];
    if (at && text && (TOWNS.has(kind) || kind === 'suburb')) tile.places.push({ text, at: world(at, f.extent), kind: TOWNS.has(kind) ? 'town' : 'suburb' });
  });
  return tile;
}
