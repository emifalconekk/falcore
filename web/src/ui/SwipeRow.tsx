import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Icon } from './Icon';

const PIN_AT = 72; // slide right this far and let go to pin
const OPEN_AT = 48; // slide left this far and the delete button stays out
const OPEN_X = -88;
const DECIDE = 8; // movement before telling a slide from a scroll

type Props = { pinned: boolean; label: string; onPin: () => void; onDelete: () => void; children: ReactNode };

/** A list row you slide with the finger: right pins, left uncovers Delete. Vertical moves still scroll. */
export function SwipeRow({ pinned, label, onPin, onDelete, children }: Props) {
  const front = useRef<HTMLDivElement>(null);
  const [x, setX] = useState(0);
  const [dragging, setDragging] = useState(false);
  const slid = useRef(false);
  const latest = useRef({ x, onPin });
  latest.current = { x, onPin };

  useEffect(() => {
    const el = front.current!;
    let start: { x: number; y: number; from: number } | null = null;
    let horizontal: boolean | null = null;
    let dx = 0;
    const onStart = (e: TouchEvent) => {
      const t = e.touches[0]!;
      start = { x: t.clientX, y: t.clientY, from: latest.current.x };
      horizontal = null;
      dx = start.from;
    };
    const onMove = (e: TouchEvent) => {
      if (!start) return;
      const t = e.touches[0]!;
      const mx = t.clientX - start.x;
      const my = t.clientY - start.y;
      if (horizontal === null) {
        if (Math.abs(mx) < DECIDE && Math.abs(my) < DECIDE) return;
        horizontal = Math.abs(mx) > Math.abs(my);
        if (horizontal) { slid.current = true; setDragging(true); }
      }
      if (!horizontal) return;
      e.preventDefault();
      dx = Math.max(OPEN_X * 1.4, Math.min(PIN_AT * 1.6, start.from + mx));
      setX(dx);
    };
    const onEnd = () => {
      if (!start || !horizontal) { start = null; return; }
      start = null;
      setDragging(false);
      if (dx >= PIN_AT) latest.current.onPin();
      setX(dx <= -OPEN_AT ? OPEN_X : 0);
    };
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

  // A slide is not a tap; a tap on an open row closes it.
  function onClickCapture(e: React.MouseEvent) {
    if (slid.current || x !== 0) {
      e.preventDefault();
      e.stopPropagation();
      setX(0);
    }
    slid.current = false;
  }

  return (
    <div className="swipe">
      <div className="swipe-pin" aria-hidden="true" style={{ width: Math.max(0, x), transition: dragging ? 'none' : 'width var(--duration-fast) var(--ease-smooth-out)' }}>
        <Icon name="pin" />{pinned ? 'Desfijar' : 'Fijar'}
      </div>
      <button type="button" className="swipe-del" aria-label={`Borrar: ${label}`} tabIndex={x < 0 ? 0 : -1} onClick={onDelete}
        style={{ width: Math.max(0, -x), transition: dragging ? 'none' : 'width var(--duration-fast) var(--ease-smooth-out)' }}>
        <Icon name="trash" />Borrar
      </button>
      <div ref={front} className="swipe-front" onClickCapture={onClickCapture}
        style={{ transform: `translateX(${x}px)`, transition: dragging ? 'none' : 'transform var(--duration-fast) var(--ease-smooth-out)' }}>
        {children}
      </div>
    </div>
  );
}
