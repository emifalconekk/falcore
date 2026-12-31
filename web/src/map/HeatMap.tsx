// The map itself. Still, it is a picture of the world; otherwise it moves with the fingers and the three buttons.
import { useCallback, useEffect, useMemo, useRef, useState, type RefObject } from 'react';
import type { LatLon } from '@panel/core';
import { reducedMotion, SLOW_MS } from '../lib/durations';
import { Icon } from '../ui/Icon';
import { COAST, draw, readWorld, type Ink, type Spot, type Streets, type World } from './draw';
import type { City } from './drawTiles';
import { bringTile, keptTiles, tilesIn, type Tile } from './tiles';
import { useMapGestures } from './useMapGestures';
import { between, dragTo, fitView, metresPerPx, scaleBar, worldView, type Point, type Size, type View } from './view';

const ZOOM_STEP = 2.5;
const TRIP_MS = SLOW_MS * 2;
/** The map has to stay still this long before it asks for streets: a trip would ask for all the ones on its way. */
const SETTLED_MS = 120;
const NO_TILES: Tile[] = [];

function readInk(): Ink & { font: string } {
  const css = getComputedStyle(document.documentElement);
  const token = (name: string) => css.getPropertyValue(name).trim();
  return { land: token('--fill2'), border: '#5b5b60', text: token('--tx'), back: token('--bg'), font: getComputedStyle(document.body).fontFamily };
}

function useWorld(): World | null {
  const [world, setWorld] = useState<World | null>(null);
  useEffect(() => {
    let alive = true;
    void import('./world.json').then((m) => alive && setWorld(readWorld(m.default)));
    return () => {
      alive = false;
    };
  }, []);
  return world;
}

function useSize(canvas: RefObject<HTMLCanvasElement | null>): Size | null {
  const [size, setSize] = useState<Size | null>(null);
  useEffect(() => {
    const el = canvas.current!;
    const measure = () => setSize({ width: el.clientWidth, height: el.clientHeight });
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    return () => observer.disconnect();
  }, [canvas]);
  return size;
}

function useSettled(view: View | null): boolean {
  const [settled, setSettled] = useState<View | null>(null);
  useEffect(() => {
    const timer = setTimeout(() => setSettled(view), SETTLED_MS);
    return () => clearTimeout(timer);
  }, [view]);
  return view === settled;
}

/** The streets for this view, once it is close enough to have any. */
function useTiles(view: View | null, size: Size | null, settled: boolean): Tile[] {
  const [arrived, setArrived] = useState(0);
  const ids = useMemo(() => (view && size && metresPerPx(view) < COAST.from ? tilesIn(view, size) : []), [view, size]);
  useEffect(() => {
    if (settled) ids.forEach((id) => void bringTile(id).then((isNew) => isNew && setArrived((n) => n + 1)));
  }, [ids, settled]);
  // `arrived` is why it looks again at what is on the phone.
  return useMemo(() => (arrived >= 0 && ids.length ? keptTiles(ids) : NO_TILES), [ids, arrived]);
}

type Props = { label: string; spots: Spot[]; streets?: Streets | null; /** Where to look; a new list travels there. */ target?: LatLon[]; still?: boolean };

export function HeatMap({ label, spots, streets = null, target, still = false }: Props) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const world = useWorld();
  const size = useSize(canvas);
  const [ink] = useState(readInk);
  const [view, setView] = useState<View | null>(null);
  const settled = useSettled(view);
  const tiles = useTiles(still ? null : view, size, settled);
  const city = useRef<City | null>(null);
  const latest = useRef(view);
  const trip = useRef(0);

  const show = useCallback((next: View) => {
    latest.current = next;
    setView(next);
  }, []);
  const travel = useCallback((to: View) => {
    cancelAnimationFrame(trip.current);
    const from = latest.current;
    if (!from || reducedMotion()) return show(to);
    let start: number | null = null;
    const step = (now: number) => {
      start ??= now;
      const t = Math.min(1, (now - start) / TRIP_MS);
      show(between(from, to, 1 - (1 - t) ** 3));
      if (t < 1) trip.current = requestAnimationFrame(step);
    };
    trip.current = requestAnimationFrame(step);
  }, [show]);
  useEffect(() => () => cancelAnimationFrame(trip.current), []);

  useEffect(() => {
    if (size?.width) travel(target?.length ? fitView(target, size) : worldView(size));
  }, [target, size, travel]);

  const drag = useCallback((from: Point, to: Point, by: number) => {
    cancelAnimationFrame(trip.current);
    if (latest.current && size) show(dragTo(latest.current, from, to, by, size));
  }, [size, show]);
  useMapGestures(canvas, still ? null : drag);

  useEffect(() => {
    if (canvas.current && view && size) city.current = draw(canvas.current, { view, size, world, spots, streets, tiles, settled, ink, font: ink.font }, city.current);
  }, [view, size, world, spots, streets, tiles, settled, ink]);

  const picture = <canvas ref={canvas} role="img" aria-label={label} />;
  if (still) return <div className="map still">{picture}</div>;
  const zoom = (by: number) => {
    if (!view || !size) return;
    const middle = { x: size.width / 2, y: size.height / 2 };
    travel(dragTo(view, middle, middle, by, size));
  };
  const bar = view && scaleBar(view);
  return (
    <div className="map">
      {picture}
      {bar && <div className="map-scale"><i style={{ width: bar.px }} />{bar.text}</div>}
      <div className="map-tools">
        <button type="button" className="chip icon" aria-label="Acercar" onClick={() => zoom(ZOOM_STEP)}><Icon name="plus" small /></button>
        <button type="button" className="chip icon" aria-label="Alejar" onClick={() => zoom(1 / ZOOM_STEP)}><Icon name="minus" small /></button>
      </div>
      <button type="button" className="chip map-world" onClick={() => size && travel(worldView(size))}>Mundo</button>
    </div>
  );
}
