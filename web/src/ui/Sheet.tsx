import { useEffect, useId, useRef, useState, type PointerEvent, type ReactNode, type RefObject } from 'react';
import { createPortal } from 'react-dom';
import { useLocation, useNavigate, useSearchParams } from 'react-router';
import { Icon } from './Icon';

const CLOSE_DISTANCE = 90;
const CLOSE_SPEED = 0.6; // px per ms: a quick flick closes even when short
const EXIT_MS = 180;

type Props = { open: boolean; title: string; onClose: () => void; children: ReactNode };

/** Bottom sheet (Apple HIG): slides up; closes with its button, Escape, the shade or a drag down. */
export function Sheet({ open, title, onClose, children }: Props) {
  if (!open) return null;
  // Portal: inside <main> the sheet would sit under the tab bar's stacking context.
  return createPortal(<SheetPanel title={title} onClose={onClose}>{children}</SheetPanel>, document.body);
}

function SheetPanel({ title, onClose, children }: Omit<Props, 'open'>) {
  const titleId = useId();
  const panel = useRef<HTMLDivElement>(null);
  const closeButton = useRef<HTMLButtonElement>(null);
  const drag = useRef<{ startY: number; startAt: number } | null>(null);
  const [leaving, setLeaving] = useState(false);
  const [offset, setOffset] = useState(0);
  const [dragging, setDragging] = useState(false);

  function requestClose() {
    if (leaving) return;
    setLeaving(true);
    window.setTimeout(onClose, EXIT_MS);
  }

  useFocusTrap(panel, closeButton, requestClose);
  useBodyScrollLock();

  function onGrabDown(e: PointerEvent) {
    e.currentTarget.setPointerCapture(e.pointerId);
    drag.current = { startY: e.clientY, startAt: performance.now() };
    setDragging(true);
  }
  function onGrabMove(e: PointerEvent) {
    if (drag.current) setOffset(Math.max(0, e.clientY - drag.current.startY));
  }
  function onGrabUp(e: PointerEvent) {
    if (!drag.current) return;
    const dy = Math.max(0, e.clientY - drag.current.startY);
    const speed = dy / Math.max(1, performance.now() - drag.current.startAt);
    drag.current = null;
    setDragging(false);
    if (dy > CLOSE_DISTANCE || speed > CLOSE_SPEED) requestClose();
    else setOffset(0);
  }

  const moved = offset > 0 && !leaving;
  return (
    <div className={leaving ? 'shade on leaving' : 'shade on'} onClick={requestClose}>
      <div
        ref={panel}
        className={leaving ? 'sheet leaving' : 'sheet'}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        onClick={(e) => e.stopPropagation()}
        style={moved ? { transform: `translateY(${offset}px)`, transition: dragging ? 'none' : undefined } : undefined}
      >
        <div className="sheet-head" data-testid="sheet-grab" onPointerDown={onGrabDown} onPointerMove={onGrabMove} onPointerUp={onGrabUp} onPointerCancel={onGrabUp}>
          <div className="grab" aria-hidden="true" />
          <h2 id={titleId}>{title}</h2>
        </div>
        <div className="sheet-body">{children}</div>
        {/* Last in reading order, first on screen: the content is what you came for. */}
        <button ref={closeButton} type="button" className="chip icon sheet-close" aria-label="Cerrar" onClick={requestClose}>
          <Icon name="close" small />
        </button>
      </div>
    </div>
  );
}

const FOCUSABLE = 'button:not([disabled]), a[href], input:not([disabled]), textarea:not([disabled]), select, [tabindex]:not([tabindex="-1"])';

/** Focus goes in on open, Tab stays inside, Escape closes, and focus returns to the opener (WAI-ARIA dialog). */
function useFocusTrap(panel: RefObject<HTMLDivElement | null>, first: RefObject<HTMLButtonElement | null>, close: () => void) {
  const closeRef = useRef(close);
  useEffect(() => {
    closeRef.current = close;
  });
  useEffect(() => {
    const opener = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    first.current?.focus();
    function onKey(e: KeyboardEvent) {
      if (e.key === 'Escape') return closeRef.current();
      if (e.key !== 'Tab' || !panel.current) return;
      const items = [...panel.current.querySelectorAll<HTMLElement>(FOCUSABLE)];
      const head = items[0];
      const tail = items.at(-1);
      if (!head || !tail) return;
      if (e.shiftKey && document.activeElement === head) {
        e.preventDefault();
        tail.focus();
      } else if (!e.shiftKey && document.activeElement === tail) {
        e.preventDefault();
        head.focus();
      }
    }
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('keydown', onKey);
      if (opener?.isConnected) opener.focus({ preventScroll: true });
    };
  }, [panel, first]);
}

function useBodyScrollLock() {
  useEffect(() => {
    const before = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = before;
    };
  }, []);
}

/**
 * Keeps which sheet is open in the address (`?detalle=sueno`): a deep link opens it,
 * and the browser back closes it instead of leaving the screen.
 */
export function useSheetParam(param = 'detalle'): [string | null, (key: string) => void, () => void] {
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const location = useLocation();
  const open = (key: string) => {
    const next = new URLSearchParams(params);
    next.set(param, key);
    navigate({ search: `?${next}` }, { state: { sheet: true } });
  };
  const close = () => {
    if ((location.state as { sheet?: boolean } | null)?.sheet) return navigate(-1);
    const next = new URLSearchParams(params);
    next.delete(param);
    navigate({ search: next.size ? `?${next}` : '' }, { replace: true });
  };
  return [params.get(param), open, close];
}
