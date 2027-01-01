const TAP_PX = 8;

/** Marks the page while a finger slides: iOS keeps the card under it pressed, and only a tap should sink it (motion.css). */
export function watchSlides() {
  const root = document.documentElement;
  // The numbers and not the Touch: Safari reuses that object from one event to the next.
  let start = { x: 0, y: 0 };
  const rest = () => root.removeAttribute('data-sliding');
  // Capture: charts and sheets stop these events from bubbling up here.
  const options = { passive: true, capture: true };
  document.addEventListener('touchstart', ({ touches }) => {
    start = { x: touches[0]!.clientX, y: touches[0]!.clientY };
    rest();
  }, options);
  document.addEventListener('touchmove', ({ touches }) => {
    if (Math.hypot(touches[0]!.clientX - start.x, touches[0]!.clientY - start.y) > TAP_PX) root.setAttribute('data-sliding', '');
  }, options);
  document.addEventListener('touchend', rest, options);
  document.addEventListener('touchcancel', rest, options);
}
