/**
 * iOS ignores user-scalable=no when accessibility zoom is on, so pinches are also cancelled here.
 * One-finger moves are left alone: they scroll the page and drag the sheets.
 */
export function blockZoomGestures() {
  const cancel = (event: Event) => event.preventDefault();
  const cancelPinch = (event: TouchEvent) => {
    if (event.touches.length > 1) event.preventDefault();
  };
  document.addEventListener('gesturestart', cancel);
  document.addEventListener('touchmove', cancelPinch, { passive: false });
}
