// The camera of the map: where it looks and how close, on a Mercator world one unit wide.
import type { LatLon } from '@panel/core';

/** `x`, `y`: the point in the middle; `scale`: how many px the whole world would take across. */
export type View = { x: number; y: number; scale: number };
export type Size = { width: number; height: number };
export type Point = { x: number; y: number };

const EQUATOR_M = 40_075_017;
const CLOSEST_M_PER_PX = 0.6;
/** Around a single short run there is still a neighbourhood to see. */
const NARROWEST_FIT_M = 1200;
/** Leaves clear the buttons on the right and the scale at the bottom. */
const FIT_MARGIN = { left: 28, right: 68, top: 28, bottom: 56 };
const NO_MARGIN = { left: 0, right: 0, top: 0, bottom: 0 };

export function project({ lat, lon }: LatLon): Point {
  return { x: lon / 360, y: -Math.log(Math.tan(Math.PI / 4 + (lat * Math.PI) / 360)) / (2 * Math.PI) };
}

/** From the south of Chile to the north of Norway: where people live. */
const WORLD = [project({ lat: -56, lon: -179 }), project({ lat: 76, lon: 179 })];

/** How many real metres a px covers in the middle of the view. */
export const metresPerPx = (view: View) => EQUATOR_M / (view.scale * Math.cosh(view.y * 2 * Math.PI));

export function keepInside(view: View, { width }: Size): View {
  const [bottom, top] = WORLD as [Point, Point];
  const closest = EQUATOR_M / (CLOSEST_M_PER_PX * Math.cosh(view.y * 2 * Math.PI));
  return {
    x: Math.min(0.5, Math.max(-0.5, view.x)),
    y: Math.min(bottom.y, Math.max(top.y, view.y)),
    scale: Math.min(closest, Math.max(width, view.scale)),
  };
}

function fitPoints(points: Point[], size: Size, margin: typeof NO_MARGIN): View {
  const [xs, ys] = [points.map((p) => p.x), points.map((p) => p.y)];
  const [left, right, top, bottom] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
  const y = (top + bottom) / 2;
  const narrowest = (NARROWEST_FIT_M / EQUATOR_M) * Math.cosh(y * 2 * Math.PI);
  const scale = Math.min((size.width - margin.left - margin.right) / Math.max(right - left, narrowest), (size.height - margin.top - margin.bottom) / Math.max(bottom - top, narrowest));
  return keepInside({ x: (left + right) / 2 + (margin.right - margin.left) / 2 / scale, y: y + (margin.bottom - margin.top) / 2 / scale, scale }, size);
}

export const worldView = (size: Size): View => fitPoints(WORLD, size, NO_MARGIN);
/** The closest view with every point in it. */
export const fitView = (points: LatLon[], size: Size): View => fitPoints(points.map(project), size, FIT_MARGIN);

export const toScreen = (p: Point, view: View, { width, height }: Size): Point => ({ x: (p.x - view.x) * view.scale + width / 2, y: (p.y - view.y) * view.scale + height / 2 });

/** Moves and zooms so that what was under `from` ends up under `to`, `by` times bigger. */
export function dragTo(view: View, from: Point, to: Point, by: number, size: Size): View {
  const world = { x: view.x + (from.x - size.width / 2) / view.scale, y: view.y + (from.y - size.height / 2) / view.scale };
  const { scale } = keepInside({ ...view, scale: view.scale * by }, size);
  return keepInside({ x: world.x - (to.x - size.width / 2) / scale, y: world.y - (to.y - size.height / 2) / scale, scale }, size);
}

/** A point of the trip between two views: the zoom changes evenly to the eye, and the target stays in line. */
export function between(a: View, b: View, t: number): View {
  const scale = a.scale * (b.scale / a.scale) ** t;
  const same = Math.abs(b.scale / a.scale - 1) < 0.01;
  const u = same ? t : (1 / scale - 1 / a.scale) / (1 / b.scale - 1 / a.scale);
  return { x: a.x + (b.x - a.x) * u, y: a.y + (b.y - a.y) * u, scale };
}

/** A round distance for the scale bar, and how long it is on screen. */
export function scaleBar(view: View): { text: string; px: number } {
  const perPx = metresPerPx(view);
  const most = perPx * 90;
  const power = 10 ** Math.floor(Math.log10(most));
  const metres = [5, 2, 1].map((n) => n * power).find((m) => m <= most)!;
  return { text: metres >= 1000 ? `${(metres / 1000).toLocaleString('es-UY')} km` : `${metres} m`, px: metres / perPx };
}
