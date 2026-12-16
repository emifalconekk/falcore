// Today's cards in a two-column grid you can rearrange like iPhone widgets, minus the jiggle:
// hold a card to lift it, drag it where you want and the others slide out of the way.
// Keyboards and screen readers move the focused card with the arrow keys.
import { useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent, type PointerEvent, type ReactNode } from 'react';
import { Icon } from './Icon';

const LONG_PRESS_MS = 450; // outside editing: hold to start editing
const LIFT_MS = 140; // while editing, on touch: a short hold lifts, a quick swipe scrolls
const MOUSE_SLOP = 4;
const TOUCH_SLOP = 8;
const EDGE = 96; // px from the top or the tab bar where dragging scrolls the page
const SLIDE = { duration: 260, easing: 'cubic-bezier(.2,.9,.3,1)' };

type Props<K extends string> = {
  items: K[];
  editing: boolean;
  label: string;
  name: (key: K) => string;
  isWide: (key: K) => boolean;
  render: (key: K) => ReactNode;
  onReorder: (next: K[]) => void;
  onRemove: (key: K) => void;
  onStartEditing: () => void;
};

type Drag<K> = {
  key: K;
  pointerId: number;
  touch: boolean;
  startX: number; startY: number;
  x: number; y: number;
  offsetX: number; offsetY: number;
  dx: number; dy: number;
  active: boolean;
  timer: number;
  lastSwap: K | null;
};

const moved = <K,>(list: K[], key: K, to: number) => {
  const next = list.filter((k) => k !== key);
  next.splice(to, 0, key);
  return next;
};

/** Half cards with no half card to pair with in their row: they take the whole row instead of leaving a gap. */
function loneHalves<K>(order: K[], isWide: (key: K) => boolean): Set<K> {
  const alone = new Set<K>();
  let open: K | null = null;
  for (const key of order) {
    if (isWide(key)) {
      if (open !== null) alone.add(open);
      open = null;
    } else open = open === null ? key : null;
  }
  if (open !== null) alone.add(open);
  return alone;
}

export function ReorderGrid<K extends string>(props: Props<K>) {
  const { items, editing, label, name, isWide, render, onReorder, onRemove, onStartEditing } = props;
  const grid = useRef<HTMLDivElement>(null);
  const drag = useRef<Drag<K> | null>(null);
  const before = useRef<Map<string, DOMRect> | null>(null);
  const refocus = useRef<K | null>(null);
  const swallowClick = useRef(false);
  const [draft, setDraft] = useState<K[] | null>(null);
  const [lifted, setLifted] = useState<K | null>(null);
  const [announcement, setAnnouncement] = useState('');
  const order = draft ?? items;
  const orderRef = useRef(order);
  orderRef.current = order;
  const shownKeys = useRef<Set<string>>(new Set(items));

  const cellOf = (key: string) => grid.current?.querySelector<HTMLElement>(`[data-card="${key}"]`) ?? null;
  const cells = () => [...(grid.current?.querySelectorAll<HTMLElement>('[data-card]') ?? [])];

  /** Remember where every card is now, so after the next render each one slides from there (FLIP). */
  function rememberPlaces() {
    before.current = new Map(cells().map((el) => [el.dataset.card!, el.getBoundingClientRect()]));
  }

  useLayoutEffect(() => {
    const d = drag.current;
    if (d?.active) place(d); // the lifted card stays under the finger in the same frame the others move
    const added = order.filter((k) => !shownKeys.current.has(k));
    shownKeys.current = new Set(order);
    for (const key of added) {
      const el = cellOf(key);
      el?.animate([{ opacity: 0, transform: 'scale(.92)' }, { opacity: 1, transform: 'none' }], SLIDE);
      el?.scrollIntoView({ block: 'center', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
    }
    const old = before.current;
    before.current = null;
    if (old) {
      for (const el of cells()) {
        const key = el.dataset.card!;
        if (key === drag.current?.key && drag.current.active) continue;
        el.getAnimations().forEach((a) => a.cancel());
        const was = old.get(key);
        const now = el.getBoundingClientRect();
        if (was && (was.left !== now.left || was.top !== now.top)) {
          el.animate([{ transform: `translate(${was.left - now.left}px, ${was.top - now.top}px)` }, { transform: 'none' }], SLIDE);
        }
      }
    }
    if (refocus.current) {
      cellOf(refocus.current)?.focus();
      refocus.current = null;
    }
  });

  // Fingers go through touch events, not pointer events: iOS Safari cancels a touch's pointer events
  // as soon as it moves over something that scrolls, and only a non-passive touchmove can stop the page scrolling.
  const touchHandlers = useRef({ begin, moveTo, end });
  useEffect(() => {
    touchHandlers.current = { begin, moveTo, end };
  });
  useEffect(() => {
    const el = grid.current;
    if (!el) return;
    const ours = (list: TouchList) => [...list].find((t) => t.identifier === drag.current?.pointerId);
    const onStart = (e: TouchEvent) => {
      const target = e.target as HTMLElement;
      const cell = target.closest<HTMLElement>('[data-card]');
      const touch = e.changedTouches[0];
      if (!cell || !touch || drag.current || target.closest('.cell-remove')) return;
      touchHandlers.current.begin(cell.dataset.card as K, touch.identifier, true, touch.clientX, touch.clientY);
    };
    const onMove = (e: TouchEvent) => {
      const touch = ours(e.changedTouches);
      if (!touch) return;
      if (drag.current?.active) e.preventDefault(); // while a card is lifted the page must not scroll under the finger
      touchHandlers.current.moveTo(touch.clientX, touch.clientY);
    };
    const onEnd = (e: TouchEvent) => { if (ours(e.changedTouches)) touchHandlers.current.end(); };
    el.addEventListener('touchstart', onStart, { passive: true });
    el.addEventListener('touchmove', onMove, { passive: false });
    el.addEventListener('touchend', onEnd);
    el.addEventListener('touchcancel', onEnd);
    return () => {
      el.removeEventListener('touchstart', onStart);
      el.removeEventListener('touchmove', onMove);
      el.removeEventListener('touchend', onEnd);
      el.removeEventListener('touchcancel', onEnd);
    };
  }, []);

  function lift(d: Drag<K>) {
    const el = cellOf(d.key);
    if (!el) return;
    const rect = el.getBoundingClientRect();
    d.active = true;
    d.offsetX = d.x - rect.left;
    d.offsetY = d.y - rect.top;
    d.dx = 0;
    d.dy = 0;
    swallowClick.current = true;
    navigator.vibrate?.(8);
    setLifted(d.key);
    requestAnimationFrame(follow);
  }

  /** Moves the lifted card so the point you grabbed stays under the finger. */
  function place(d: Drag<K>) {
    const el = cellOf(d.key);
    if (!el) return;
    const rect = el.getBoundingClientRect();
    d.dx += d.x - d.offsetX - rect.left;
    d.dy += d.y - d.offsetY - rect.top;
    el.style.transform = `translate(${d.dx}px, ${d.dy}px) scale(1.03)`;
  }

  /** One frame of dragging: scroll near the edges, keep the card under the finger, make room where it hovers. */
  function follow() {
    const d = drag.current;
    if (!d?.active) return;
    if (d.y < EDGE) window.scrollBy(0, -Math.ceil((EDGE - d.y) / 8));
    else if (d.y > innerHeight - EDGE - 60) window.scrollBy(0, Math.ceil((d.y - innerHeight + EDGE + 60) / 8));
    place(d);
    const over = cells().find((c) => {
      if (c.dataset.card === d.key) return false;
      const r = c.getBoundingClientRect();
      return d.x >= r.left && d.x <= r.right && d.y >= r.top && d.y <= r.bottom;
    });
    const overKey = (over?.dataset.card ?? null) as K | null;
    if (overKey && overKey !== d.lastSwap) {
      rememberPlaces();
      setDraft(moved(orderRef.current, d.key, orderRef.current.indexOf(overKey)));
    }
    d.lastSwap = overKey;
    requestAnimationFrame(follow);
  }

  /** A press on a card: a hold lifts it (or starts editing); with a mouse, moving while editing lifts it right away. */
  function begin(key: K, pointerId: number, touch: boolean, x: number, y: number) {
    const d: Drag<K> = { key, pointerId, touch, startX: x, startY: y, x, y, offsetX: 0, offsetY: 0, dx: 0, dy: 0, active: false, timer: 0, lastSwap: null };
    drag.current = d;
    if (!editing) {
      d.timer = window.setTimeout(() => { onStartEditing(); lift(d); }, LONG_PRESS_MS);
    } else if (touch) {
      d.timer = window.setTimeout(() => lift(d), LIFT_MS);
    }
  }

  function onPointerDown(e: PointerEvent, key: K) {
    if (e.pointerType === 'touch') return; // fingers go through touch events, see above
    if (e.button !== 0 || (e.target as HTMLElement).closest('.cell-remove')) return;
    begin(key, e.pointerId, e.pointerType !== 'mouse', e.clientX, e.clientY);
    addEventListener('pointermove', onMove);
    addEventListener('pointerup', onUp);
    addEventListener('pointercancel', onUp);
  }

  function onMove(e: globalThis.PointerEvent) {
    if (drag.current && e.pointerId === drag.current.pointerId) moveTo(e.clientX, e.clientY);
  }

  function moveTo(x: number, y: number) {
    const d = drag.current;
    if (!d) return;
    d.x = x;
    d.y = y;
    if (d.active) return;
    const distance = Math.hypot(d.x - d.startX, d.y - d.startY);
    if (!d.touch && editing && distance > MOUSE_SLOP) lift(d);
    else if (distance > (d.touch ? TOUCH_SLOP : MOUSE_SLOP)) end(); // it was a scroll or a tap, not a hold
  }

  function onUp(e: globalThis.PointerEvent) {
    if (drag.current && e.pointerId === drag.current.pointerId) end();
  }

  function end() {
    removeEventListener('pointermove', onMove);
    removeEventListener('pointerup', onUp);
    removeEventListener('pointercancel', onUp);
    const d = drag.current;
    drag.current = null;
    if (!d) return;
    clearTimeout(d.timer);
    if (!d.active) return;
    const el = cellOf(d.key);
    if (el) {
      const from = el.style.transform;
      el.style.transform = '';
      el.animate([{ transform: from }, { transform: 'none' }], SLIDE);
    }
    setLifted(null);
    const final = orderRef.current;
    if (final.join() !== items.join()) onReorder(final);
    setDraft(null);
    setAnnouncement(`${name(d.key)}, lugar ${final.indexOf(d.key) + 1} de ${final.length}`);
  }

  useEffect(() => () => {
    if (drag.current) clearTimeout(drag.current.timer);
    drag.current = null;
  }, []);

  function onKeyDown(e: KeyboardEvent, key: K) {
    if (!editing || e.target !== e.currentTarget) return;
    const index = order.indexOf(key);
    const by = e.key === 'ArrowUp' || e.key === 'ArrowLeft' ? -1 : e.key === 'ArrowDown' || e.key === 'ArrowRight' ? 1 : 0;
    if (by !== 0) {
      e.preventDefault();
      const to = index + by;
      if (to < 0 || to >= order.length) return;
      const next = moved(order, key, to);
      rememberPlaces();
      refocus.current = key;
      onReorder(next);
      setAnnouncement(`${name(key)}, lugar ${to + 1} de ${next.length}`);
    } else if (e.key === 'Delete' || e.key === 'Backspace') {
      e.preventDefault();
      remove(key);
    }
  }

  function remove(key: K) {
    rememberPlaces();
    onRemove(key);
    setAnnouncement(`${name(key)} quitada de Hoy`);
  }

  const alone = loneHalves(order, isWide);
  return (
    <>
      <div ref={grid} className={editing ? 'cards editing' : 'cards'} role={editing ? 'list' : undefined} aria-label={editing ? label : undefined}
        onClickCapture={(e) => {
          if (swallowClick.current) {
            swallowClick.current = false;
            e.preventDefault();
            e.stopPropagation();
          }
        }}>
        {order.map((key) => (
          <div key={key} data-card={key} role={editing ? 'listitem' : undefined}
            className={`cell${isWide(key) ? ' wide' : ''}${!editing && alone.has(key) ? ' alone' : ''}${lifted === key ? ' lifted' : ''}`}
            tabIndex={editing ? 0 : undefined}
            aria-label={editing ? name(key) : undefined}
            aria-roledescription={editing ? 'tarjeta movible' : undefined}
            aria-keyshortcuts={editing ? 'ArrowUp ArrowDown Delete' : undefined}
            onPointerDown={(e) => onPointerDown(e, key)}
            onKeyDown={(e) => onKeyDown(e, key)}
            onContextMenu={(e) => e.preventDefault()}>
            <div className="cell-body" inert={editing}>{render(key)}</div>
            {editing && (
              <button type="button" className="cell-remove" aria-label={`Quitar ${name(key)}`} onClick={() => remove(key)}>
                <Icon name="minus" small />
              </button>
            )}
          </div>
        ))}
      </div>
      <div role="status" className="sr">{announcement}</div>
    </>
  );
}
