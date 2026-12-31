import { describe, expect, it } from 'vitest';
import { evenOut, heatLevel, heatOf, kmBetween, mapSummary, measureScale, placeName, placesOf, readTrack, TRACK_METRICS, unpackTrack, type MapRun, type TrackPoint } from '../src/run-map';

// Invented: a straight avenue in the middle of the ocean, one point every 10 m.
const LAT = -40;
const M = 1 / 111_320; // degrees of latitude in a metre
const street = (metres: number, { from = 0, speed = 2.5, hr = 140 as number | null, lon = -30 } = {}): TrackPoint[] =>
  Array.from({ length: metres / 10 + 1 }, (_, i) => ({ lat: LAT + (from + i * 10) * M, lon, t: (i * 10) / speed, hr }));
const totalKm = (tracks: TrackPoint[][]) => heatOf(tracks).nodes.reduce((sum, n) => sum + n.km, 0);
const hottest = (tracks: TrackPoint[][]) => Math.max(...heatOf(tracks).nodes.map((n) => n.km));

describe('the heat of the map', () => {
  it('adds up the km run, not the GPS points', () => {
    const everyMetre = Array.from({ length: 501 }, (_, i) => ({ lat: LAT + i * M, lon: -30, t: i / 2.5, hr: null }));
    expect(totalKm([street(500)])).toBeCloseTo(0.5, 2);
    expect(totalKm([everyMetre])).toBeCloseTo(0.5, 2);
  });

  it('two runs along the same block heat it twice as much as one', () => {
    expect(hottest([street(500), street(500)])).toBeCloseTo(2 * hottest([street(500)]), 5);
  });

  it('a street run twice is one line, joined block to block', () => {
    const once = heatOf([street(500)]);
    const twice = heatOf([street(500), street(500)]);
    expect(twice.nodes).toHaveLength(once.nodes.length);
    expect(twice.edges).toEqual(once.edges);
    expect(once.edges).toHaveLength(once.nodes.length - 1);
  });

  it('two runs far apart are not joined', () => {
    const { nodes, edges } = heatOf([street(100), street(100, { from: 5000 })]);
    expect(edges.every(([a, b]) => kmBetween(nodes[a]!, nodes[b]!) < 0.08)).toBe(true);
  });

  it('a slanted street has the same heat from end to end, however the grid cuts it', () => {
    const slanted = Array.from({ length: 60 }, (_, i) => ({ lat: LAT + i * 10 * M, lon: -30 - i * 6 * M, t: i * 4, hr: 140 }));
    const spread = (nodes: { km: number }[]) => { const km = nodes.slice(3, -3).map((n) => n.km); return Math.max(...km) / Math.min(...km); };
    const heat = heatOf([slanted, slanted]);
    expect(spread(heat.nodes)).toBeGreaterThan(3);
    expect(spread(evenOut(heat))).toBeLessThan(1.6);
    expect(evenOut(heatOf([slanted]))[10]!.km * 2).toBeCloseTo(evenOut(heat)[10]!.km, 5);
  });

  it('knows how fast and at what heart rate each block was run', () => {
    const { nodes } = heatOf([street(200, { speed: 2.5, hr: 140 }), street(200, { speed: 5, hr: 170 })]);
    for (const n of nodes) {
      expect(n.seconds / n.km).toBeCloseTo(300, 0); // 400 s/km and 200 s/km over the same metres
      expect(n.hr).toBeCloseTo(150, 0); // two thirds of the time at 140
    }
    expect(heatOf([street(200, { hr: null })]).nodes[0]!.hr).toBeNull();
  });

  it('the scale keeps a place with few runs in sight', () => {
    expect(heatLevel(100, 100)).toBe(1);
    expect(heatLevel(1, 100)).toBeGreaterThan(0.1);
    expect(heatLevel(50, 100)).toBeGreaterThan(heatLevel(10, 100));
    expect(heatLevel(0, 0)).toBe(0);
  });
});

describe('a track from Garmin', () => {
  const garmin = (points: { lat: number; lon: number; s: number }[], hr: (s: number) => number | null = () => null) => ({
    activityId: 1, columns: [...TRACK_METRICS], rows: points.map((p) => [p.s, p.lat, p.lon, hr(p.s)]),
  });
  const walk = (metres: number[], every = 4) => metres.map((m, i) => ({ lat: LAT + m * M, lon: -30, s: i * every }));

  it('comes back as it went in, to about a metre, with its heart rate', () => {
    const packed = readTrack(garmin(walk([0, 10, 20, 30, 40]), (s) => (s < 12 ? 120 : 150)))!;
    const track = unpackTrack(packed);
    expect(track[0]).toMatchObject({ t: 0, hr: 120 });
    expect(track.at(-1)).toMatchObject({ t: 16, hr: 150 });
    expect(kmBetween(track[0]!, track.at(-1)!)).toBeCloseTo(0.04, 2);
    expect(packed.every(Number.isInteger)).toBe(true);
  });

  it('a straight street keeps only its ends, and a corner stays', () => {
    const straight = walk(Array.from({ length: 50 }, (_, i) => i * 10));
    expect(unpackTrack(readTrack(garmin(straight))!)).toHaveLength(2);
    const turn = Array.from({ length: 20 }, (_, i) => ({ lat: LAT + 490 * M, lon: -30 + (i + 1) * 0.0002, s: 200 + i * 6 }));
    expect(unpackTrack(readTrack(garmin([...straight, ...turn]))!)).toHaveLength(3);
  });

  it('standing still adds neither km nor time', () => {
    const jitter = Array.from({ length: 60 }, (_, i) => 100 + (i % 2));
    const stopped = walk([...Array.from({ length: 11 }, (_, i) => i * 10), ...jitter, ...Array.from({ length: 10 }, (_, i) => 110 + i * 10)]);
    const track = unpackTrack(readTrack(garmin(stopped))!);
    expect(totalKm([track])).toBeCloseTo(0.2, 2);
    expect(track.at(-1)!.t).toBeLessThanOrEqual(84);
  });

  it('a run without GPS has no track', () => {
    expect(readTrack({ activityId: 1, columns: [...TRACK_METRICS], rows: [[0, null, null, 120], [1, null, null, 121]] })).toBeNull();
    expect(readTrack({ activityId: 1, columns: [...TRACK_METRICS], rows: [] })).toBeNull();
    expect(readTrack(null)).toBeNull();
  });
});

describe('the color of each measure', () => {
  // 100 blocks from 300 to 399 s/km, and one badly read by the GPS.
  const blocks = [...Array.from({ length: 100 }, (_, i) => ({ lat: 0, lon: 0, km: 0.1, seconds: (300 + i) / 10, hr: 120 + i / 2 })), { lat: 0, lon: 0, km: 0.1, seconds: 5, hr: null }];

  it('faster is brighter, and one bad reading does not flatten the rest', () => {
    const pace = measureScale(blocks, 'pace')!;
    expect(pace.low).toBeCloseTo(394, -1);
    expect(pace.high).toBeCloseTo(304, -1);
    expect(pace.level(300)).toBe(1);
    expect(pace.level(400)).toBe(0);
    expect(pace.level(350)).toBeCloseTo(0.5, 1);
  });

  it('a higher heart rate is brighter, and a block without one has no color', () => {
    const hr = measureScale(blocks, 'hr')!;
    expect(hr.level(170)).toBe(1);
    expect(hr.level(null)).toBeNull();
    expect(measureScale([{ lat: 0, lon: 0, km: 1, seconds: 300, hr: null }], 'hr')).toBeNull();
  });
});

const run = (id: string, at: MapRun['at'], values: Partial<MapRun> = {}): MapRun => ({ id, date: '2030-03-01', name: 'Puerto Sur - Suave', surface: 'street', km: 8, seconds: 2880, avgHr: 140, gain: 40, at, ...values });

describe('what the map says in words', () => {
  it('counts the street runs of the period, and tells what stayed out', () => {
    const summary = mapSummary([
      run('a', [-40, -30]), run('b', [-42, -30], { km: 12 }), run('old', [-10, -30], { date: '2029-01-01' }),
      run('t', null, { surface: 'treadmill', km: 5 }), run('n', null, { km: 3 }),
    ], '2030-02-01');
    expect(summary).toMatchObject({ runs: 2, km: 20, treadmillKm: 5, withoutRoute: 1 });
    expect(summary.places).toHaveLength(2);
  });

  it('a period with only treadmill has no places', () => {
    expect(mapSummary([run('t', null, { surface: 'treadmill' })], '2030-02-01')).toMatchObject({ places: [], runs: 0, km: 0, treadmillKm: 8 });
  });
});

describe('the places', () => {

  it('groups runs that start near each other, from more to fewer km', () => {
    const places = placesOf([
      run('a', [-40, -30], { km: 5, seconds: 1500, avgHr: 150, gain: 10 }),
      run('b', [-42, -30], { name: 'Isla Norte - Larga', km: 20 }),
      run('c', [-40.03, -30.02], { km: 10, seconds: 3600, avgHr: 135, gain: null, date: '2030-03-05' }),
    ]);
    expect(places.map((p) => [p.name, p.runs, p.km])).toEqual([['Isla Norte', 1, 20], ['Puerto Sur', 2, 15]]);
    expect(places[1]).toMatchObject({ seconds: 5100, avgHr: 139, gain: 10, longestKm: 10, last: '2030-03-05' });
  });

  it('leaves out treadmill runs and runs without GPS', () => {
    expect(placesOf([run('a', null), run('b', null, { surface: 'treadmill' })])).toEqual([]);
  });

  it('takes the name most of its runs give', () => {
    expect(placesOf([run('a', [-40, -30], { name: 'Calle larga - Sábado' }), run('b', [-40, -30]), run('c', [-40, -30], { name: 'Puerto Sur Carrera' }), run('d', [-40, -30], { name: 'Umbral' })])[0]!.name).toBe('Puerto Sur');
    expect(placesOf([run('a', [-40, -30], { name: 'Umbral' })])[0]!.name).toBeNull();
  });

  it('reads the place from the name of the activity', () => {
    expect(placeName('Puerto Sur - Z2 30min - Miércoles')).toBe('Puerto Sur');
    expect(placeName('Puerto Sur Carrera')).toBe('Puerto Sur');
    expect(placeName('Carrera')).toBeNull();
    expect(placeName('Umbral 3x10')).toBeNull();
  });
});
