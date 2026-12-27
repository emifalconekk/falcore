type Handlers = { start: (e: TouchEvent) => void; move: (e: TouchEvent) => void; end?: (e: TouchEvent) => void };

/** Follows a finger on `el`; returns the cleanup. React's touch handlers are passive, so a `move` there could not stop the scroll. */
export function onTouch(el: HTMLElement, { start, move, end }: Handlers): () => void {
  const until = new AbortController();
  const { signal } = until;
  el.addEventListener('touchstart', start, { passive: true, signal });
  el.addEventListener('touchmove', move, { passive: false, signal });
  if (end) for (const type of ['touchend', 'touchcancel'] as const) el.addEventListener(type, end, { signal });
  return () => until.abort();
}
