// Invented streets as the map service sends them: the same block grid in every tile, with a park and water.
import type { Page } from '@playwright/test';
import { PbfWriter } from 'pbf';

const EXTENT = 4096;
type Feature = { type: 1 | 2 | 3; props: Record<string, string>; line: [number, number][] };

const zigzag = (n: number) => (n << 1) ^ (n >> 31);
function geometry({ type, line }: Feature): number[] {
  const out: number[] = [];
  let [x, y] = [0, 0];
  line.forEach(([px, py], i) => {
    if (i < 2) out.push(i === 0 ? 9 : ((line.length - 1) << 3) | 2);
    out.push(zigzag(px - x), zigzag(py - y));
    [x, y] = [px, py];
  });
  return type === 3 ? [...out, 15] : out;
}

function writeLayer({ name, features }: { name: string; features: Feature[] }, pbf: PbfWriter): void {
  const keys = [...new Set(features.flatMap((f) => Object.keys(f.props)))];
  const values = [...new Set(features.flatMap((f) => Object.values(f.props)))];
  pbf.writeVarintField(15, 2);
  pbf.writeStringField(1, name);
  for (const f of features) {
    pbf.writeMessage(2, (feature: Feature, p: PbfWriter) => {
      p.writePackedVarint(2, Object.entries(feature.props).flatMap(([k, v]) => [keys.indexOf(k), values.indexOf(v)]));
      p.writeVarintField(3, feature.type);
      p.writePackedVarint(4, geometry(feature));
    }, f);
  }
  for (const key of keys) pbf.writeStringField(3, key);
  for (const value of values) pbf.writeMessage(4, (v: string, p: PbfWriter) => p.writeStringField(1, v), value);
  pbf.writeVarintField(5, EXTENT);
}

const box = (x: number, y: number, w: number, h: number): [number, number][] => [[x, y], [x, y + h], [x + w, y + h], [x + w, y]];
const NAMES = ['Calle del Puerto', 'Avenida de los Pinos', 'Ombú', 'Doctor Juan Carlos Fernández'];

function streetTile(): Buffer {
  const streets: Feature[] = Array.from({ length: 16 }, (_, i) => i * 256 + 128).flatMap((at, i) => {
    const props = { class: i % 5 === 2 ? 'primary' : 'minor', name: NAMES[i % NAMES.length]! };
    return [{ type: 2 as const, props, line: [[0, at], [EXTENT, at]] as [number, number][] }, { type: 2 as const, props: { ...props, name: `${props.name} ${i}` }, line: [[at, 0], [at, EXTENT]] as [number, number][] }];
  });
  const pbf = new PbfWriter();
  const layers: { name: string; features: Feature[] }[] = [
    { name: 'water', features: [{ type: 3, props: { class: 'ocean' }, line: box(0, 3300, EXTENT, 796) }] },
    { name: 'landcover', features: [{ type: 3, props: { class: 'grass' }, line: box(1408, 896, 768, 768) }] },
    { name: 'transportation', features: streets },
    { name: 'transportation_name', features: streets },
    { name: 'place', features: [{ type: 1, props: { class: 'suburb', name: 'Barrio Sur' }, line: [[2600, 1100]] }] },
  ];
  for (const l of layers) pbf.writeMessage(3, writeLayer, l);
  return Buffer.from(pbf.finish());
}

const TILE = streetTile();
/** Call it after `mockApi`. Returns the tiles asked for. */
export async function mockStreets(page: Page): Promise<string[]> {
  const asked: string[] = [];
  await page.route('**/api/map/tiles/**', (route) => {
    asked.push(new URL(route.request().url()).pathname);
    return route.fulfill({ contentType: 'application/x-protobuf', body: TILE });
  });
  return asked;
}
