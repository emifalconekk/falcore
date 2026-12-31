// Paints the map on a canvas: the world from afar, the streets up close.
import type { Heat, LatLon } from '@panel/core';
import { cityFor, overlap, placeCity, SEA, type Box, type City } from './drawTiles';
import type { Tile } from './tiles';
import { metresPerPx, project, toScreen, type Point, type Size, type View } from './view';

type Packed = { arcs: number[][]; land: number[][]; borders: number[] };
export type World = { land: Path2D; borders: Path2D };
export type Spot = LatLon & { name: string | null; size: number; level: number | null };
export type Streets = { points: Point[]; /** Pairs of points, from the coldest to the hottest. */ steps: [number, number][][] };
export type Ink = { land: string; border: string; text: string; back: string };

/** How many metres a px covers where one drawing gives way to the other. */
const SPOTS_TO_STREETS = { from: 400, to: 90 };
/** The world gives way to the streets of the city: its coast is about 4 km off in places. */
export const COAST = { from: 900, to: 250 };
/** The usual colors of a heat map, from cold to hot. The same in every season: here they are a scale, not decoration. */
export const HEAT_RAMP = ['#3d6bff', '#1f9dff', '#12c8e8', '#1fd8a0', '#6fdc4a', '#c9e02c', '#ffd21f', '#ffa012', '#ff6a14', '#ff2a1c'];

export function readWorld({ arcs, land, borders }: Packed): World {
  const points = arcs.map((arc) => {
    let [x, y] = [0, 0];
    const line: Point[] = [];
    for (let i = 0; i < arc.length; i += 2) {
      x += arc[i]!;
      y += arc[i + 1]!;
      line.push(project({ lon: x / 100, lat: Math.min(84, y / 100) }));
    }
    return line;
  });
  const shapes = { land: new Path2D(), borders: new Path2D() };
  for (const ring of land) {
    // The east of Russia crosses to the other edge of the map: it goes on past this one instead of drawing a stripe back.
    let [last, turn] = [0, 0];
    ring.flatMap((i) => (i < 0 ? [...points[~i]!].reverse() : points[i]!)).forEach((p, i) => {
      if (i > 0 && Math.abs(p.x - last) > 0.5) turn -= Math.sign(p.x - last);
      last = p.x;
      if (i > 0) shapes.land.lineTo(p.x + turn, p.y);
      else shapes.land.moveTo(p.x, p.y);
    });
    shapes.land.closePath();
  }
  for (const border of borders) points[border]!.forEach((p, i) => (i ? shapes.borders.lineTo(p.x, p.y) : shapes.borders.moveTo(p.x, p.y)));
  return shapes;
}

const stepOf = (level: number) => Math.min(HEAT_RAMP.length - 1, Math.floor(level * HEAT_RAMP.length));

/** The ink of a level from 0 to 1. Without a level, the plain one. */
const inkOf = (level: number | null, { border }: Ink) => (level === null ? border : HEAT_RAMP[stepOf(level)]!);

export function streetsOf(heat: Heat, levels: (number | null)[]): Streets {
  const steps: [number, number][][] = HEAT_RAMP.map(() => []);
  for (const [a, b] of heat.edges) {
    const known = [levels[a]!, levels[b]!].filter((l) => l !== null);
    if (known.length === 0) continue;
    const level = known.reduce((x, y) => x + y, 0) / known.length;
    steps[stepOf(level)]!.push([a, b]);
  }
  return { points: heat.nodes.map(project), steps };
}

/** 0 at `from` metres per px or farther, 1 at `to` or closer. */
function closeness(view: View, { from, to }: { from: number; to: number }): number {
  const t = Math.log(from / metresPerPx(view)) / Math.log(from / to);
  return Math.min(1, Math.max(0, t));
}

type Scene = { view: View; size: Size; world: World | null; spots: Spot[]; streets: Streets | null; tiles: Tile[]; settled: boolean; ink: Ink; font: string };

/** Give back the city it returns the next time. */
export function draw(canvas: HTMLCanvasElement, scene: Scene, before: City | null): City | null {
  const { size } = scene;
  const ratio = Math.min(3, devicePixelRatio || 1);
  const [width, height] = [Math.round(size.width * ratio), Math.round(size.height * ratio)];
  if (canvas.width !== width || canvas.height !== height) [canvas.width, canvas.height] = [width, height];
  const ctx = canvas.getContext('2d')!;
  ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
  ctx.clearRect(0, 0, size.width, size.height);
  const city = cityFor(scene, before, ratio);
  if (city) placeCity(ctx, city, 'streets', scene.view, size);
  drawWorld(ctx, scene, ratio);
  const close = scene.streets ? closeness(scene.view, SPOTS_TO_STREETS) : 0;
  if (close > 0) drawStreets(ctx, scene, close);
  if (city) placeCity(ctx, city, 'names', scene.view, size);
  if (close < 1) drawSpots(ctx, scene, 1 - close);
  return city;
}

function drawWorld(ctx: CanvasRenderingContext2D, { view, size, world, streets, ink }: Scene, ratio: number): void {
  const alpha = 1 - closeness(view, COAST);
  if (!world || alpha === 0) return;
  ctx.save();
  ctx.globalAlpha = alpha;
  if (streets) {
    ctx.fillStyle = SEA;
    ctx.fillRect(0, 0, size.width, size.height);
  }
  const corner = toScreen({ x: 0, y: 0 }, view, size);
  ctx.setTransform(view.scale * ratio, 0, 0, view.scale * ratio, corner.x * ratio, corner.y * ratio);
  ctx.fillStyle = ink.land;
  ctx.fill(world.land, 'evenodd');
  ctx.strokeStyle = ink.border;
  ctx.lineWidth = 0.6 / view.scale;
  ctx.stroke(world.borders);
  ctx.restore();
}

function drawStreets(ctx: CanvasRenderingContext2D, { view, size, streets }: Scene, alpha: number): void {
  const at = streets!.points.map((p) => toScreen(p, view, size));
  const seen = (p: Point) => p.x > -50 && p.x < size.width + 50 && p.y > -50 && p.y < size.height + 50;
  ctx.save();
  ctx.lineCap = 'round';
  const width = Math.min(7, Math.max(2, 14 / metresPerPx(view)));
  const paths = streets!.steps.map((pairs) => {
    const path = new Path2D();
    for (const [a, b] of pairs) {
      if (!seen(at[a]!) && !seen(at[b]!)) continue;
      path.moveTo(at[a]!.x, at[a]!.y);
      path.lineTo(at[b]!.x, at[b]!.y);
    }
    return path;
  });
  // Every glow goes under every street.
  for (const { wide, opacity } of [{ wide: 3, opacity: 0.28 }, { wide: 1, opacity: 1 }]) {
    ctx.lineWidth = width * wide;
    ctx.globalAlpha = alpha * opacity;
    paths.forEach((path, i) => {
      ctx.strokeStyle = HEAT_RAMP[i]!;
      ctx.stroke(path);
    });
  }
  ctx.restore();
}

const MOST_LABELS_FROM = 6000; // metres per px: farther away every name would sit on the same spot

function drawSpots(ctx: CanvasRenderingContext2D, scene: Scene, alpha: number): void {
  const { view, size, spots, ink } = scene;
  ctx.save();
  ctx.globalAlpha = alpha;
  // The biggest at the bottom, so a small neighbour stays in sight.
  const placed = [...spots].sort((a, b) => b.size - a.size).map((s) => ({ ...toScreen(project(s), view, size), spot: s, radius: 4 + 7 * s.size, color: inkOf(s.level, ink) }));
  for (const { x, y, radius, color } of placed) {
    const glow = ctx.createRadialGradient(x, y, 0, x, y, radius * 2.6);
    glow.addColorStop(0, color);
    glow.addColorStop(1, 'transparent');
    ctx.globalAlpha = alpha * 0.55;
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(x, y, radius * 2.6, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = alpha;
  for (const { x, y, radius, color } of placed) {
    ctx.beginPath();
    ctx.arc(x, y, radius, 0, Math.PI * 2);
    ctx.fillStyle = color;
    ctx.fill();
    ctx.lineWidth = 1.5;
    ctx.strokeStyle = ink.back;
    ctx.stroke();
  }
  if (metresPerPx(view) < MOST_LABELS_FROM) drawNames(ctx, scene, placed);
  ctx.restore();
}

function drawNames(ctx: CanvasRenderingContext2D, { size, ink, font }: Scene, placed: { x: number; y: number; radius: number; spot: Spot }[]): void {
  ctx.font = `600 15px ${font}`;
  ctx.textBaseline = 'middle';
  ctx.lineJoin = 'round';
  const taken: Box[] = placed.map((p) => ({ left: p.x - p.radius, right: p.x + p.radius, top: p.y - p.radius, bottom: p.y + p.radius }));
  for (const { x, y, radius, spot } of placed) {
    if (!spot.name) continue;
    const wide = ctx.measureText(spot.name).width;
    const left = x + radius + 7 + wide > size.width - 8 ? x - radius - 7 - wide : x + radius + 7;
    const box = { left, right: left + wide, top: y - 9, bottom: y + 9 };
    if (box.left < 4 || taken.some((t) => overlap(t, box))) continue;
    taken.push(box);
    ctx.strokeStyle = ink.back;
    ctx.lineWidth = 4;
    ctx.strokeText(spot.name, left, y);
    ctx.fillStyle = ink.text;
    ctx.fillText(spot.name, left, y);
  }
}
