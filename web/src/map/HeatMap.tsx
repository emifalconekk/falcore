// The map itself. Still, it is a picture of the world; otherwise it moves with the fingers and the three buttons.
import { useCallback, useEffect, useRef, useState, type RefObject } from 'react';
import type { LatLon } from '@panel/core';
import { reducedMotion, SLOW_MS } from '../lib/durations';
import { Icon } from '../ui/Icon';
import { draw, rampOf, readWorld, type Ink, type Spot, type Streets, type World } from './draw';
import { useMapGestures } from './useMapGestures';
import { between, dragTo, fitView, scaleBar, worldView, type Point, type Size, type View } from './view';

const ZOOM_STEP = 2.5;
const TRIP_MS = SLOW_MS * 2;

function readInk(): Ink & { font: string } {
  const css = getComputedStyle(document.documentElement);
  const token = (name: string) => css.getPropertyValue(name).trim();
  return { land: token('--fill2'), border: '#5b5b60', text: token('--tx'), back: token('--bg'), ramp: rampOf(token('--accent-rgb').split(',').map(Number)), font: getComputedStyle(document.body).fontFamily };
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

type Props = { label: string; spots: Spot[]; streets?: Streets | null; /** Where to look; a new list travels there. */ target?: LatLon[]; still?: boolean };

export function HeatMap({ label, spots, streets = null, target, still = false }: Props) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const world = useWorld();
  const size = useSize(canvas);
  const [ink] = useState(readInk);
  const [view, setView] = useState<View | null>(null);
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
    if (canvas.current && view && size) draw(canvas.current, { view, size, world, spots, streets, ink, font: ink.font });
  }, [view, size, world, spots, streets, ink]);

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
