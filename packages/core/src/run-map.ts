// Where the runs were: a light copy of each route, the heat of every block, and the runs grouped by place.
import type { HrSample } from './run-detail';
import { mean } from './stats';

export type LatLon = { lat: number; lon: number };
/** `t` counts the seconds in motion since the start, so a stop does not slow the block down. */
export type TrackPoint = LatLon & { t: number; hr: number | null };
/** One run on the map; `at` is where it started, null on a treadmill, without GPS or while its route is still to come. */
export type MapRun = {
  id: string; date: string; name: string; surface: 'street' | 'treadmill' | null;
  km: number; seconds: number; avgHr: number | null; gain: number | null; at: [number, number] | null;
};
/** `pending`: street runs whose route the sync has not asked for yet. */
export type RunMapView = { today: string; runs: MapRun[]; pending: number };

const METRES_PER_DEGREE = 111_320;
const metresPerLon = (lat: number) => METRES_PER_DEGREE * Math.cos((lat * Math.PI) / 180);

/** Straight line between two points. */
export function kmBetween(a: LatLon, b: LatLon): number {
  const rad = Math.PI / 180;
  const h = Math.sin(((b.lat - a.lat) * rad) / 2) ** 2 + Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin(((b.lon - a.lon) * rad) / 2) ** 2;
  return 12_742 * Math.asin(Math.min(1, Math.sqrt(h)));
}

// ---- The route, small enough to keep one per run ----

/** Slower than this is standing at a light: the GPS wanders, the runner does not. */
const STOPPED_M_S = 0.8;
const TOLERANCE_M = 4;
const DEGREE_STEPS = 1e5; // about a metre

type GarminPoint = LatLon & { time: number };

function garminPoints(raw: unknown): GarminPoint[] {
  const line = (raw as { geoPolylineDTO?: { polyline?: unknown } | null } | null)?.geoPolylineDTO?.polyline;
  return Array.isArray(line) ? (line as GarminPoint[]).filter((p) => [p?.lat, p?.lon, p?.time].every(Number.isFinite)) : [];
}

function metresToLine(p: LatLon, a: LatLon, b: LatLon): number {
  const xy = (q: LatLon) => [(q.lon - a.lon) * metresPerLon(a.lat), (q.lat - a.lat) * METRES_PER_DEGREE] as const;
  const [px, py] = xy(p);
  const [bx, by] = xy(b);
  const length = bx * bx + by * by;
  const along = length === 0 ? 0 : Math.min(1, Math.max(0, (px * bx + py * by) / length));
  return Math.hypot(px - along * bx, py - along * by);
}

/** Drops the points a straight line already explains (Douglas-Peucker). */
function simplify<T extends LatLon>(points: T[]): T[] {
  if (points.length < 3) return points;
  const last = points.length - 1;
  let far = 0;
  let farthest = TOLERANCE_M;
  for (let i = 1; i < last; i += 1) {
    const d = metresToLine(points[i]!, points[0]!, points[last]!);
    if (d > farthest) [far, farthest] = [i, d];
  }
  return far === 0 ? [points[0]!, points[last]!] : [...simplify(points.slice(0, far + 1)).slice(0, -1), ...simplify(points.slice(far))];
}

/** Garmin's route as whole numbers, each point as its change from the one before: latitude, longitude, seconds in motion, heart rate (0: unknown). Null without GPS. */
export function readTrack(raw: unknown, samples: HrSample[]): number[] | null {
  const line = garminPoints(raw);
  if (line.length < 2) return null;
  const hrAt = new Map(samples.map((s) => [s.t, s.hr]));
  const every = samples.length > 1 ? samples[1]!.t - samples[0]!.t : 1;
  const points: TrackPoint[] = [];
  let moving = 0;
  line.forEach((p, i) => {
    const before = line[i - 1];
    const seconds = before ? (p.time - before.time) / 1000 : 0;
    if (before && (kmBetween(before, p) * 1000) / Math.max(seconds, 0.001) < STOPPED_M_S) return;
    moving += seconds;
    const elapsed = Math.floor((p.time - line[0]!.time) / 1000 / every) * every;
    points.push({ lat: p.lat, lon: p.lon, t: moving, hr: hrAt.get(elapsed) ?? points.at(-1)?.hr ?? null });
  });
  if (points.length < 2) return null;
  const whole = simplify(points).map((p) => [Math.round(p.lat * DEGREE_STEPS), Math.round(p.lon * DEGREE_STEPS), Math.round(p.t), p.hr ?? 0]);
  return whole.flatMap((p, i) => (i === 0 ? p : p.map((v, k) => v - whole[i - 1]![k]!)));
}

export function unpackTrack(packed: number[]): TrackPoint[] {
  const points: TrackPoint[] = [];
  const at = [0, 0, 0, 0];
  for (let i = 0; i < packed.length; i += 4) {
    at.forEach((v, k) => { at[k] = v + packed[i + k]!; });
    points.push({ lat: at[0]! / DEGREE_STEPS, lon: at[1]! / DEGREE_STEPS, t: at[2]!, hr: at[3] || null });
  }
  return points;
}

// ---- The heat ----

const CELL_M = 25;
const STEP_M = 5;

/** What was run inside one square of the grid, drawn where those metres really were. */
export type HeatNode = LatLon & { km: number; seconds: number; hr: number | null };
/** `edges` join the squares a run crossed one after the other, so a street run many times is still one line. */
export type Heat = { nodes: HeatNode[]; edges: [number, number][] };

type Cell = { index: number; lat: number; lon: number; km: number; seconds: number; hrTime: number; beats: number };

export function heatOf(tracks: TrackPoint[][]): Heat {
  const cells = new Map<string, Cell>();
  const edges = new Map<string, [number, number]>();
  for (const track of tracks) {
    let last: Cell | null = null;
    for (let i = 1; i < track.length; i += 1) {
      const [a, b] = [track[i - 1]!, track[i]!];
      const km = kmBetween(a, b);
      if (km === 0) continue;
      const steps = Math.ceil((km * 1000) / STEP_M);
      const seconds = (b.t - a.t) / steps;
      for (let s = 0; s < steps; s += 1) {
        const along = (s + 0.5) / steps;
        const lat = a.lat + (b.lat - a.lat) * along;
        const lon = a.lon + (b.lon - a.lon) * along;
        const row = Math.floor((lat * METRES_PER_DEGREE) / CELL_M);
        const key = `${row}:${Math.floor((lon * metresPerLon((row * CELL_M) / METRES_PER_DEGREE)) / CELL_M)}`;
        const cell = cells.get(key) ?? { index: cells.size, lat: 0, lon: 0, km: 0, seconds: 0, hrTime: 0, beats: 0 };
        cells.set(key, cell);
        const part = km / steps;
        cell.lat += lat * part;
        cell.lon += lon * part;
        cell.km += part;
        cell.seconds += seconds;
        if (b.hr !== null) {
          cell.hrTime += seconds;
          cell.beats += b.hr * seconds;
        }
        if (last && last !== cell) {
          const pair: [number, number] = last.index < cell.index ? [last.index, cell.index] : [cell.index, last.index];
          edges.set(pair.join(':'), pair);
        }
        last = cell;
      }
    }
  }
  return {
    nodes: [...cells.values()].map((c) => ({ lat: c.lat / c.km, lon: c.lon / c.km, km: c.km, seconds: c.seconds, hr: c.hrTime > 0 ? c.beats / c.hrTime : null })),
    edges: [...edges.values()],
  };
}

const EVEN_ROUNDS = 3;

/** Each square averaged with the ones next to it along the street: the grid cuts some corners short, and the same street would change color for no reason. */
export function evenOut({ nodes, edges }: Heat): HeatNode[] {
  let current = nodes;
  for (let round = 0; round < EVEN_ROUNDS; round += 1) {
    const sums = current.map((n) => ({ km: n.km, seconds: n.seconds, hrTime: n.hr === null ? 0 : n.seconds, beats: (n.hr ?? 0) * n.seconds, count: 1 }));
    const add = (to: number, from: number) => {
      const [s, n] = [sums[to]!, current[from]!];
      s.km += n.km;
      s.seconds += n.seconds;
      s.hrTime += n.hr === null ? 0 : n.seconds;
      s.beats += (n.hr ?? 0) * n.seconds;
      s.count += 1;
    };
    for (const [a, b] of edges) {
      add(a, b);
      add(b, a);
    }
    current = current.map((n, i) => {
      const s = sums[i]!;
      return { ...n, km: s.km / s.count, seconds: s.seconds / s.count, hr: s.hrTime > 0 ? s.beats / s.hrTime : null };
    });
  }
  return current;
}

/** How bright a value is next to the highest one, from 0 to 1. Not in proportion: one run has to show beside a hundred. */
export const heatLevel = (value: number, max: number): number => (value > 0 && max > 0 ? (value / max) ** 0.4 : 0);

export const MAP_MEASURES = ['km', 'pace', 'hr'] as const;
export type MapMeasure = (typeof MAP_MEASURES)[number];
/** `low` is drawn darkest and `high` brightest; for the pace, `high` is the fastest. */
export type MeasureScale = { low: number; high: number; level: (value: number | null) => number | null };

type Measured = Pick<HeatNode, 'km' | 'seconds' | 'hr'>;
export function measureOf(node: Measured, measure: MapMeasure): number | null {
  return measure === 'km' ? node.km : measure === 'hr' ? node.hr : node.km > 0 ? node.seconds / node.km : null;
}

/** Colors go from the 5th to the 95th percentile, so one block misread by the GPS does not leave the rest looking the same. Null with nothing to measure. */
export function measureScale(nodes: HeatNode[], measure: MapMeasure): MeasureScale | null {
  const values = nodes.map((n) => measureOf(n, measure)).filter((v): v is number => v !== null).sort((a, b) => a - b);
  if (values.length === 0) return null;
  if (measure === 'km') return { low: 0, high: values.at(-1)!, level: (v) => v && Math.min(1, heatLevel(v, values.at(-1)!)) };
  const at = (share: number) => values[Math.round(share * (values.length - 1))]!;
  const [low, high] = measure === 'pace' ? [at(0.95), at(0.05)] : [at(0.05), at(0.95)];
  return { low, high, level: (v) => (v === null ? null : high === low ? 0.5 : Math.min(1, Math.max(0, (v - low) / (high - low)))) };
}

// ---- The places ----

const SAME_PLACE_KM = 25;

export type RunPlace = LatLon & {
  id: string; name: string | null; runs: number; km: number; seconds: number;
  avgHr: number | null; gain: number; longestKm: number; last: string; runIds: string[];
};

/** "Puerto Sur - Umbral" and Garmin's own "Puerto Sur Carrera" happened in Puerto Sur. */
export function placeName(activity: string): string | null {
  const [head, ...rest] = activity.split(' - ');
  if (rest.length > 0) return head!.trim() || null;
  return /^(.+) (Carrera|Running)$/.exec(activity.trim())?.[1] ?? null;
}

function mostCommon(names: (string | null)[]): string | null {
  const count = new Map<string, number>();
  for (const name of names) if (name) count.set(name, (count.get(name) ?? 0) + 1);
  return [...count].sort((a, b) => b[1] - a[1])[0]?.[0] ?? null;
}

const sum = (values: number[]) => values.reduce((a, b) => a + b, 0);
const start = (run: MapRun): LatLon => ({ lat: run.at![0], lon: run.at![1] });

/** Runs that started near each other, from more to fewer km. */
export function placesOf(runs: MapRun[]): RunPlace[] {
  const groups: MapRun[][] = [];
  for (const run of runs.filter((r) => r.at !== null)) {
    const near = groups.filter((g) => g.some((r) => kmBetween(start(r), start(run)) <= SAME_PLACE_KM));
    const joined = [...near.flat(), run];
    groups.splice(0, groups.length, ...groups.filter((g) => !near.includes(g)), joined);
  }
  return groups.map((g) => {
    const withHr = g.filter((r) => r.avgHr !== null);
    const hrTime = sum(withHr.map((r) => r.seconds));
    return {
      id: g[0]!.id, name: mostCommon(g.map((r) => placeName(r.name))),
      lat: mean(g.map((r) => r.at![0]))!, lon: mean(g.map((r) => r.at![1]))!,
      runs: g.length, km: sum(g.map((r) => r.km)), seconds: sum(g.map((r) => r.seconds)),
      avgHr: hrTime > 0 ? Math.round(sum(withHr.map((r) => r.avgHr! * r.seconds)) / hrTime) : null,
      gain: sum(g.map((r) => r.gain ?? 0)), longestKm: Math.max(...g.map((r) => r.km)),
      last: g.map((r) => r.date).sort().at(-1)!, runIds: g.map((r) => r.id),
    };
  }).sort((a, b) => b.km - a.km);
}

export type MapSummary = { places: RunPlace[]; runs: number; km: number; treadmillKm: number; withoutRoute: number };

/** The runs since `from`, in numbers. `withoutRoute`: street runs that are not on the map. */
export function mapSummary(runs: MapRun[], from: string): MapSummary {
  const inPeriod = runs.filter((r) => r.date >= from);
  const placed = inPeriod.filter((r) => r.at !== null);
  const treadmill = inPeriod.filter((r) => r.surface === 'treadmill');
  return {
    places: placesOf(placed), runs: placed.length, km: sum(placed.map((r) => r.km)), treadmillKm: sum(treadmill.map((r) => r.km)),
    withoutRoute: inPeriod.length - placed.length - treadmill.length,
  };
}
