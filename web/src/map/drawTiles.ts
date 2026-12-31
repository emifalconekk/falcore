// The streets of the city, dark enough for the heat to stand out. A city has thousands of lines: it is painted once and moves as a picture.
import { metresPerPx, toScreen, type Point, type Size, type View } from './view';
import type { RoadKind, Tile } from './tiles';

export const SEA = '#0b131c';
const LAND = '#1b1b1f';
const GREEN = '#17261c';
const BUILDINGS = '#232328';
const ROADS: { kind: RoadKind; color: string; metres: number; least: number }[] = [
  { kind: 'path', color: '#303036', metres: 3, least: 0.6 },
  { kind: 'minor', color: '#424249', metres: 8, least: 0.8 },
  { kind: 'major', color: '#5f5f69', metres: 14, least: 1.4 },
];
const WIDEST_ROAD_PX = 12;
/** Between how many metres per px each name helps: closer in, the whole screen is the same town. */
const TOWNS = { from: 12, to: 90 };
const SUBURBS_UP_TO = 22;
const STREETS_UP_TO = 9;
/** A town's name goes above its middle, where the runs are. */
const TOWN_LIFT_PX = 22;

/** What sits on the corners of the map, with its margin: `.map-world`, `.map-tools` and `.map-scale`. */
const BUTTONS = { world: { width: 98, height: 60 }, zoom: { width: 60, height: 112 }, scale: { width: 110, height: 48 } };

export type Box = { left: number; right: number; top: number; bottom: number };
export const overlap = (a: Box, b: Box) => a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom;

function drawTiles(ctx: CanvasRenderingContext2D, tiles: Tile[], view: View, size: Size, ratio: number): void {
  const perPx = metresPerPx(view);
  for (const zoom of new Set(tiles.map((t) => t.z))) {
    const wide = view.scale / 2 ** zoom;
    const level = tiles.filter((t) => t.z === zoom);
    // One layer of every tile at a time: each shape goes a little over its edge, and the next tile must not cut it.
    const layer = (paint: (tile: Tile) => void) => {
      for (const tile of level) {
        const corner = toScreen({ x: tile.x / 2 ** zoom - 0.5, y: tile.y / 2 ** zoom - 0.5 }, view, size);
        ctx.setTransform(wide * ratio, 0, 0, wide * ratio, corner.x * ratio, corner.y * ratio);
        paint(tile);
      }
    };
    const fill = (color: string, shape: 'green' | 'water' | 'buildings') => {
      ctx.fillStyle = color;
      layer((tile) => ctx.fill(tile[shape]));
    };
    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.fillStyle = LAND;
    const seam = 0.5 / wide;
    layer(() => ctx.fillRect(-seam, -seam, 1 + 2 * seam, 1 + 2 * seam));
    fill(GREEN, 'green');
    fill(SEA, 'water');
    fill(BUILDINGS, 'buildings');
    for (const { kind, color, metres, least } of ROADS) {
      ctx.strokeStyle = color;
      ctx.lineWidth = Math.min(WIDEST_ROAD_PX, Math.max(least, metres / perPx)) / wide;
      layer((tile) => ctx.stroke(tile.roads[kind]));
    }
    ctx.restore();
  }
}

type Label = { text: string; at: Point; angle: number; font: string; color: string; room: number };

function labelsOf(tiles: Tile[], view: View, size: Size, font: string): Label[] {
  const perPx = metresPerPx(view);
  const places = tiles.flatMap((t) => t.places).filter((p) => (p.kind === 'town' ? perPx > TOWNS.from && perPx < TOWNS.to : perPx < SUBURBS_UP_TO))
    .map((p) => {
      const at = toScreen(p.at, view, size);
      const town = p.kind === 'town';
      return { text: p.text, at: { x: at.x, y: at.y - (town ? TOWN_LIFT_PX : 0) }, angle: 0, font: `600 ${town ? 16 : 14}px ${font}`, color: town ? '#e6e6ea' : '#a9a9b2', room: Infinity };
    });
  if (perPx > STREETS_UP_TO) return places;
  const streets = tiles.flatMap((t) => t.streets).map(({ text, from, to, major }) => {
    const [a, b] = [toScreen(from, view, size), toScreen(to, view, size)];
    const angle = Math.atan((b.y - a.y) / (b.x - a.x || 1e-6)); // never upside down
    return { text, at: { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }, angle, font: `500 13px ${font}`, color: '#c3c3ca', room: Math.hypot(b.x - a.x, b.y - a.y), major };
  });
  return [...places, ...streets.sort((a, b) => Number(b.major) - Number(a.major) || b.room - a.room)];
}

/** Names over everything else, the important ones first; one that would touch another, a button or the edge of the map (`seen`) is left out. */
function drawTileNames(ctx: CanvasRenderingContext2D, tiles: Tile[], view: View, size: Size, seen: Box, font: string): void {
  const taken: Box[] = [
    { ...seen, left: seen.right - BUTTONS.world.width, bottom: seen.top + BUTTONS.world.height },
    { ...seen, left: seen.right - BUTTONS.zoom.width, top: seen.bottom - BUTTONS.zoom.height },
    { ...seen, right: seen.left + BUTTONS.scale.width, top: seen.bottom - BUTTONS.scale.height },
  ];
  const cut = (b: Box) => overlap(b, seen) && (b.left < seen.left + 4 || b.right > seen.right - 4 || b.top < seen.top + 4 || b.bottom > seen.bottom - 4);
  const written = new Set<string>();
  ctx.save();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.lineJoin = 'round';
  ctx.lineWidth = 4;
  ctx.strokeStyle = LAND;
  for (const { text, at, angle, font: face, color, room } of labelsOf(tiles, view, size, font)) {
    if (written.has(text) || at.x < 0 || at.y < 0 || at.x > size.width || at.y > size.height) continue;
    ctx.font = face;
    const wide = ctx.measureText(text).width;
    if (wide > room) continue;
    const [w, h] = [(wide * Math.abs(Math.cos(angle)) + 16 * Math.abs(Math.sin(angle))) / 2, (wide * Math.abs(Math.sin(angle)) + 16 * Math.abs(Math.cos(angle))) / 2];
    const box = { left: at.x - w, right: at.x + w, top: at.y - h, bottom: at.y + h };
    if (cut(box) || taken.some((t) => overlap(t, box))) continue;
    taken.push(box);
    written.add(text);
    ctx.save();
    ctx.translate(at.x, at.y);
    ctx.rotate(angle);
    ctx.strokeText(text, 0, 0);
    ctx.fillStyle = color;
    ctx.fillText(text, 0, 0);
    ctx.restore();
  }
  ctx.restore();
}

/** The painted city, somewhat bigger than the map so it can move without painting again. */
export type City = { view: View; tiles: Tile[]; streets: HTMLCanvasElement; names: HTMLCanvasElement };
type CityScene = { tiles: Tile[]; view: View; size: Size; font: string; /** The map is not moving. */ settled: boolean };

const MARGIN = 0.35;
/** How much the picture can stretch before it looks blurry. */
const STRETCH = { from: 0.6, to: 1.7 };

function placeOf(city: City, view: View, size: Size): Box {
  const by = view.scale / city.view.scale;
  const middle = toScreen(city.view, view, size);
  const [w, h] = [size.width * (0.5 + MARGIN) * by, size.height * (0.5 + MARGIN) * by];
  return { left: middle.x - w, right: middle.x + w, top: middle.y - h, bottom: middle.y + h };
}

function stillGood(city: City, { tiles, view, size, settled }: CityScene): boolean {
  if (city.tiles !== tiles && (settled || city.tiles.length === 0)) return false;
  if (settled) return city.view === view;
  const by = view.scale / city.view.scale;
  const { left, right, top, bottom } = placeOf(city, view, size);
  return by > STRETCH.from && by < STRETCH.to && left <= 0 && top <= 0 && right >= size.width && bottom >= size.height;
}

function layer(size: Size, ratio: number, paint: (ctx: CanvasRenderingContext2D) => void): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  [canvas.width, canvas.height] = [Math.round(size.width * ratio), Math.round(size.height * ratio)];
  const ctx = canvas.getContext('2d')!;
  ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
  paint(ctx);
  return canvas;
}

/** The same city if it still serves for this scene, or a new one. */
export function cityFor(scene: CityScene, before: City | null, ratio: number): City | null {
  const { tiles, view, size, font } = scene;
  if (tiles.length === 0) return null;
  if (before && stillGood(before, scene)) return before;
  const [dx, dy] = [size.width * MARGIN, size.height * MARGIN];
  const big = { width: size.width + 2 * dx, height: size.height + 2 * dy };
  const seen = { left: dx, right: dx + size.width, top: dy, bottom: dy + size.height };
  return {
    view, tiles,
    streets: layer(big, ratio, (ctx) => drawTiles(ctx, tiles, view, big, ratio)),
    names: layer(big, ratio, (ctx) => drawTileNames(ctx, tiles, view, big, seen, font)),
  };
}

export function placeCity(ctx: CanvasRenderingContext2D, city: City, part: 'streets' | 'names', view: View, size: Size): void {
  const { left, right, top, bottom } = placeOf(city, view, size);
  ctx.drawImage(city[part], left, top, right - left, bottom - top);
}
