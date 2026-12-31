// Writes src/map/world.json: the world's coast and borders, light enough to live in the app.
// Source: Natural Earth 1:50m (public domain), as packed in world-atlas@2 (countries-50m.json).
// Usage: node web/scripts/world.mjs path/to/countries-50m.json
import { readFileSync, writeFileSync } from 'node:fs';

const TOLERANCE = 0.04; // degrees, about 4 km
const STEPS = 100; // whole numbers in hundredths of a degree
const SMALLEST = 0.03; // square degrees: tinier islands are left out
const SOUTH = -60; // Antarctica is left out

const topo = JSON.parse(readFileSync(process.argv[2], 'utf8'));
const { scale, translate } = topo.transform;
const arcs = topo.arcs.map((arc) => {
  let [x, y] = [0, 0];
  return arc.map(([dx, dy]) => { x += dx; y += dy; return [x * scale[0] + translate[0], y * scale[1] + translate[1]]; });
});

function away(p, a, b) {
  const [dx, dy] = [b[0] - a[0], b[1] - a[1]];
  const length = dx * dx + dy * dy;
  const t = length === 0 ? 0 : Math.min(1, Math.max(0, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / length));
  return Math.hypot(p[0] - a[0] - t * dx, p[1] - a[1] - t * dy);
}
function simplify(points) {
  if (points.length < 3) return points;
  let [far, farthest] = [0, TOLERANCE];
  for (let i = 1; i < points.length - 1; i += 1) {
    const d = away(points[i], points[0], points.at(-1));
    if (d > farthest) [far, farthest] = [i, d];
  }
  return far === 0 ? [points[0], points.at(-1)] : [...simplify(points.slice(0, far + 1)).slice(0, -1), ...simplify(points.slice(far))];
}
const light = arcs.map(simplify);
const ringPoints = (ring) => ring.flatMap((i) => (i < 0 ? [...light[~i]].reverse() : light[i]));
const area = (points) => Math.abs(points.reduce((sum, [x, y], i) => { const [nx, ny] = points[(i + 1) % points.length]; return sum + x * ny - nx * y; }, 0)) / 2;

const polygons = (o) => (o.type === 'GeometryCollection' ? o.geometries.flatMap(polygons) : o.type === 'Polygon' ? [o.arcs] : o.type === 'MultiPolygon' ? o.arcs : []);
const land = polygons(topo.objects.land).flat().filter((ring) => { const p = ringPoints(ring); return area(p) > SMALLEST && p.some(([, y]) => y > SOUTH); });

const uses = new Map();
for (const country of topo.objects.countries.geometries) for (const i of new Set(polygons(country).flat(2).map((i) => (i < 0 ? ~i : i)))) uses.set(i, (uses.get(i) ?? 0) + 1);
const borders = [...uses].filter(([, n]) => n > 1).map(([i]) => i);

// Only the arcs in use, renumbered; every point after the first is its change from the one before.
const kept = [...new Set([...land.flat().map((i) => (i < 0 ? ~i : i)), ...borders])];
const number = new Map(kept.map((old, i) => [old, i]));
const packed = kept.map((i) => {
  const whole = light[i].map(([x, y]) => [Math.round(x * STEPS), Math.round(y * STEPS)]);
  return whole.flatMap(([x, y], k) => (k === 0 ? [x, y] : [x - whole[k - 1][0], y - whole[k - 1][1]]));
});
const world = { arcs: packed, land: land.map((ring) => ring.map((i) => (i < 0 ? ~number.get(~i) : number.get(i)))), borders: borders.map((i) => number.get(i)) };
const out = new URL('../src/map/world.json', import.meta.url);
writeFileSync(out, `${JSON.stringify(world)}\n`);
console.log(`${land.length} coasts, ${borders.length} borders, ${packed.reduce((n, a) => n + a.length / 2, 0)} points`);
