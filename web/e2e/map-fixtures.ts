// Invented runs: made-up places in Patagonia, on streets that do not exist.
import { readTrack, type MapRun, type RunMapView } from '@panel/core';
import { TODAY } from './fixtures';

type Corner = [north: number, east: number]; // metres from the start
const LOOPS: Record<string, Corner[]> = {
  park: [[0, 0], [0, 900], [250, 1300], [700, 1350], [1100, 900], [1100, 200], [700, -100], [0, 0]],
  coast: [[0, 0], [-300, 700], [-420, 1600], [-380, 2600], [-700, 3500], [-380, 2600], [-420, 1600], [-300, 700], [0, 0]],
  hill: [[0, 0], [0, 900], [600, 900], [600, 1800], [1400, 1800], [1400, 900], [600, 900], [0, 900], [0, 0]],
};
const PLACES = {
  south: { name: 'Puerto Sur', at: [-45.86, -67.5] }, lake: { name: 'Villa del Lago', at: [-41.13, -71.3] }, north: { name: 'Isla Norte', at: [-42.77, -65.03] },
} as const;

/** Runs through the corners at `speed`, with the few metres a watch is always off. */
function garmin(place: keyof typeof PLACES, loop: string, seed: number, speed: number) {
  const [lat, lon] = PLACES[place].at;
  const corners = LOOPS[loop]!;
  const off = (i: number) => 4 * Math.sin(i / 9 + seed) + 2 * Math.sin(i / 2.3 + seed * 3);
  const points: { lat: number; lon: number; time: number }[] = [];
  let time = 1_900_000_000_000;
  corners.slice(1).forEach(([n2, e2], c) => {
    const [n1, e1] = corners[c]!;
    const steps = Math.ceil(Math.hypot(n2 - n1, e2 - e1) / 12);
    for (let s = 0; s < steps; s += 1) {
      const i = points.length;
      points.push({ lat: lat + (n1 + ((n2 - n1) * s) / steps + off(i)) / 111_320, lon: lon + (e1 + ((e2 - e1) * s) / steps + off(i + 50)) / (111_320 * Math.cos((lat * Math.PI) / 180)), time });
      time += 12_000 / speed / (1 + 0.15 * Math.sin(i / 25 + seed));
    }
  });
  return { geoPolylineDTO: { polyline: points } };
}

const day = (back: number) => new Date(Date.parse(TODAY) - back * 86_400_000).toISOString().slice(0, 10);
const street = (i: number, place: keyof typeof PLACES, loop: string, km: number, back: number): MapRun & { loop: string; place: keyof typeof PLACES } =>
  ({ id: `m${i}`, date: day(back), name: `${PLACES[place].name} - Suave`, surface: 'street', km, seconds: km * (330 + (i % 5) * 12), avgHr: 138 + (i % 6) * 3, gain: 20 + i * 3, at: [...PLACES[place].at], loop, place });
const RUNS = [
  ...Array.from({ length: 14 }, (_, i) => street(i, 'south', i % 3 === 0 ? 'coast' : i % 4 === 1 ? 'hill' : 'park', 8, 2 + i * 6)),
  ...Array.from({ length: 4 }, (_, i) => street(20 + i, 'lake', i ? 'hill' : 'coast', 10, 100 + i * 9)),
  street(30, 'north', 'coast', 12, 420),
];

export const runTracks = Object.fromEntries(RUNS.map((r, i) =>
  [r.id, readTrack(garmin(r.place, r.loop, i * 1.7, 2.6 + (i % 4) * 0.25), Array.from({ length: 700 }, (_, s) => ({ t: s * 5, hr: 128 + Math.round(20 * Math.sin(s / 60) ** 2) + (i % 6) * 3, speed: null })))!]));
export const runMap: RunMapView = {
  today: TODAY, pending: 0,
  runs: [
    ...RUNS.map(({ loop: _l, place: _p, ...run }) => run),
    { id: 't1', date: day(4), name: 'Cinta suave', surface: 'treadmill', km: 6, seconds: 2100, avgHr: 142, gain: null, at: null },
    { id: 'n1', date: day(5), name: 'Sin satélites', surface: 'street', km: 5, seconds: 1800, avgHr: 140, gain: null, at: null },
  ],
};
