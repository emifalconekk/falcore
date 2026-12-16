import { useEffect, useId, useLayoutEffect, useRef, useState, type PointerEvent, type ReactNode, type RefObject } from 'react';
import { createPortal } from 'react-dom';
import { useLocation, useNavigate, useSearchParams } from 'react-router';
import { Icon } from './Icon';

// Two resting heights, like iOS sheets: half the screen, and almost all of it.
const MEDIUM = 0.55;
const LARGE = 0.92;
const CLOSE_DISTANCE = 90;
const FLICK = 0.5; // px per ms: a quick flick decides even when the drag is short
const TAP = 6;
const RUBBER = 0.2; // past the top it resists instead of stopping dead
const EXIT_MS = 180;

type Props = { open: boolean; title: string; onClose: () => void; children: ReactNode };
type Detent = 'medium' | 'large';

/** Bottom sheet (Apple HIG): opens at half height, drag up to grow, drag down to shrink or close. */
export function Sheet({ open, title, onClose, children }: Props) {
  if (!open) return null;
  // Portal: inside <main> the sheet would sit under the tab bar's stacking context.
  return createPortal(<SheetPanel title={title} onClose={onClose}>{children}</SheetPanel>, document.body);
}

/** Height of each detent in px, never taller than the content needs. */
function useDetentHeights(head: RefObject<HTMLDivElement | null>, body: RefObject<HTMLDivElement | null>) {
  const [heights, setHeights] = useState<Record<Detent, number> | null>(null);
  useLayoutEffect(() => {
    const measure = () => {
      if (!head.current || !body.current) return;
      const natural = head.current.offsetHeight + body.current.scrollHeight + 28;
      setHeights({ medium: Math.min(natural, innerHeight * MEDIUM), large: Math.min(natural, innerHeight * LARGE) });
    };
    measure();
    const observer = new ResizeObserver(measure);
    if (body.current?.firstElementChild) observer.observe(body.current.firstElementChild);
    addEventListener('resize', measure);
    return () => {
      observer.disconnect();
      removeEventListener('resize', measure);
    };
  }, [head, body]);
  return heights;
}

function SheetPanel({ title, onClose, children }: Omit<Props, 'open'>) {
  const titleId = useId();
  const panel = useRef<HTMLDivElement>(null);
  const head = useRef<HTMLDivElement>(null);
  const body = useRef<HTMLDivElement>(null);
  const closeButton = useRef<HTMLButtonElement>(null);
  const shade = useRef<HTMLDivElement>(null);
  const drag = useRef<{ startY: number; startAt: number; startHeight: number } | null>(null);
  const heights = useDetentHeights(head, body);
  const [detent, setDetent] = useState<Detent>('medium');
  const [live, setLive] = useState<number | null>(null); // height under the finger while dragging
  const [leaving, setLeaving] = useState(false);

  function requestClose() {
    if (leaving) return;
    setLeaving(true);
    window.setTimeout(onClose, EXIT_MS);
  }

  useFocusTrap(panel, closeButton, requestClose);
  useBodyScrollLock();
  useStillBackground(shade, body);

  const rest = heights ? heights[detent] : null;

  function startDrag(y: number) {
    if (rest !== null) drag.current = { startY: y, startAt: performance.now(), startHeight: rest };
  }
  function moveDrag(y: number) {
    if (drag.current) setLive(drag.current.startHeight - (y - drag.current.startY));
  }
  function endDrag(y: number) {
    if (!drag.current || !heights) return;
    const dy = y - drag.current.startY;
    const speed = dy / Math.max(1, performance.now() - drag.current.startAt);
    const height = drag.current.startHeight - dy;
    drag.current = null;
    setLive(null);
    const canGrow = heights.large > heights.medium + 4;
    if (height < heights.medium - CLOSE_DISTANCE || (speed > FLICK && height <= heights.medium + 4)) return requestClose();
    if (Math.abs(dy) < TAP) return setDetent(canGrow && detent === 'medium' ? 'large' : 'medium'); // tap on the handle
    if (speed < -FLICK && canGrow) return setDetent('large');
    if (speed > FLICK) return setDetent('medium');
    setDetent(canGrow && height > (heights.medium + heights.large) / 2 ? 'large' : 'medium');
  }

  function onGrabDown(e: PointerEvent) {
    e.currentTarget.setPointerCapture(e.pointerId);
    startDrag(e.clientY);
  }
  useContentPullDown(body, { startDrag, moveDrag, endDrag });

  // Scrolling the content up at half height grows the sheet, as on iOS.
  function onBodyScroll() {
    if (detent === 'medium' && (body.current?.scrollTop ?? 0) > 8 && heights && heights.large > heights.medium + 4) setDetent('large');
  }

  const style = (() => {
    if (rest === null || leaving || !heights) return undefined;
    if (live === null) return { height: rest };
    const height = live > heights.large ? heights.large + (live - heights.large) * RUBBER : Math.max(live, heights.medium);
    return { height, transform: `translateY(${Math.max(0, heights.medium - live)}px)`, transition: 'none' };
  })();

  return (
    <div ref={shade} className={leaving ? 'shade on leaving' : 'shade on'} onClick={requestClose}>
      <div ref={panel} className={leaving ? 'sheet leaving' : 'sheet'} role="dialog" aria-modal="true" aria-labelledby={titleId}
        onClick={(e) => e.stopPropagation()} style={leaving && rest !== null ? { height: rest } : style}>
        <div ref={head} className="sheet-head" data-testid="sheet-grab" onPointerDown={onGrabDown} onPointerMove={(e) => moveDrag(e.clientY)} onPointerUp={(e) => endDrag(e.clientY)} onPointerCancel={(e) => endDrag(e.clientY)}>
          <div className="grab" aria-hidden="true" />
          <h2 id={titleId}>{title}</h2>
        </div>
        <div ref={body} className="sheet-body" onScroll={onBodyScroll}><div>{children}</div></div>
        {/* Last in reading order, first on screen: the content is what you came for. */}
        <button ref={closeButton} type="button" className="chip icon sheet-close" aria-label="Cerrar" onClick={requestClose}>
          <Icon name="close" small />
        </button>
      </div>
    </div>
  );
}

type DragHandlers = { startDrag: (y: number) => void; moveDrag: (y: number) => void; endDrag: (y: number) => void };

/**
 * Pulling the content down while it is scrolled to the top drags the sheet, as on iOS.
 * Touch events, not pointer events: only a non-passive touchmove can stop iOS from bouncing the page instead.
 */
function useContentPullDown(body: RefObject<HTMLDivElement | null>, handlers: DragHandlers) {
  const latest = useRef(handlers);
  useEffect(() => {
    latest.current = handlers;
  });
  useEffect(() => {
    const el = body.current;
    if (!el) return;
    let startY = 0;
    let lastY = 0;
    let dragging = false;
    const onStart = (e: TouchEvent) => {
      startY = lastY = e.touches[0]!.clientY;
      dragging = false;
    };
    const onMove = (e: TouchEvent) => {
      lastY = e.touches[0]!.clientY;
      if (!dragging && lastY > startY && el.scrollTop <= 0) {
        dragging = true;
        latest.current.startDrag(startY);
      }
      if (!dragging) return;
      e.preventDefault();
      latest.current.moveDrag(lastY);
    };
    const onEnd = () => {
      if (dragging) latest.current.endDrag(lastY);
      dragging = false;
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
  }, [body]);
}

/**
 * iOS ignores `overflow: hidden` on the body, so a finger over the shade, the header or content
 * with nowhere left to scroll would move the screen behind. Only the content may scroll, and only while it can.
 */
function useStillBackground(shade: RefObject<HTMLDivElement | null>, body: RefObject<HTMLDivElement | null>) {
  useEffect(() => {
    const el = shade.current;
    if (!el) return;
    let lastY = 0;
    const onStart = (e: TouchEvent) => {
      lastY = e.touches[0]!.clientY;
    };
    const onMove = (e: TouchEvent) => {
      const y = e.touches[0]!.clientY;
      const down = y > lastY;
      lastY = y;
      const content = body.current;
      const inContent = !!content && content.contains(e.target as Node);
      const canScroll = inContent && (down ? content.scrollTop > 0 : content.scrollTop + content.clientHeight < content.scrollHeight - 1);
      if (!canScroll && e.cancelable) e.preventDefault();
    };
    el.addEventListener('touchstart', onStart, { passive: true });
    el.addEventListener('touchmove', onMove, { passive: false });
    return () => {
      el.removeEventListener('touchstart', onStart);
      el.removeEventListener('touchmove', onMove);
    };
  }, [shade, body]);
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
