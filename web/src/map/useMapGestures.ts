import { useEffect, type RefObject } from 'react';
import { onTouch } from '../lib/touch';
import type { Point } from './view';

/** What was under `from` goes under `to`, `by` times bigger. */
type Drag = (from: Point, to: Point, by: number) => void;

/** One finger moves the map and two bring it closer. Nothing of it reaches the sheet or the page behind. Null: the map stays still. */
export function useMapGestures(canvas: RefObject<HTMLCanvasElement | null>, drag: Drag | null): void {
  useEffect(() => {
    const el = canvas.current;
    if (!el || !drag) return;
    const fingers = new Map<number, Point>();
    const until = new AbortController();
    const { signal } = until;
    const spread = () => {
      const [a, b = a] = [...fingers.values()];
      return { middle: { x: (a!.x + b!.x) / 2, y: (a!.y + b!.y) / 2 }, gap: Math.hypot(a!.x - b!.x, a!.y - b!.y) };
    };
    const at = (e: PointerEvent) => {
      const box = el.getBoundingClientRect();
      return { x: e.clientX - box.left, y: e.clientY - box.top };
    };
    el.addEventListener('pointerdown', (e) => {
      if (fingers.size === 2) return;
      el.setPointerCapture(e.pointerId);
      fingers.set(e.pointerId, at(e));
    }, { signal });
    el.addEventListener('pointermove', (e) => {
      if (!fingers.has(e.pointerId)) return;
      const before = spread();
      fingers.set(e.pointerId, at(e));
      const after = spread();
      drag(before.middle, after.middle, before.gap > 0 && after.gap > 0 ? after.gap / before.gap : 1);
    }, { signal });
    for (const type of ['pointerup', 'pointercancel'] as const) el.addEventListener(type, (e) => fingers.delete(e.pointerId), { signal });
    const keep = (e: TouchEvent) => e.stopPropagation();
    const stopTouch = onTouch(el, {
      start: keep,
      move: (e) => {
        keep(e);
        e.preventDefault();
      },
    });
    return () => {
      until.abort();
      stopTouch();
    };
  }, [canvas, drag]);
}
