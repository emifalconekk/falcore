const TAP_PX = 8;

/** Marks the page while a finger slides: iOS keeps the card under it pressed, and only a tap should sink it (motion.css). */
export function watchSlides() {
  const root = document.documentElement;
  let start: Touch | undefined;
  const rest = () => root.removeAttribute('data-sliding');
  const options = { passive: true };
  document.addEventListener('touchstart', (event) => {
    start = event.touches[0];
    rest();
  }, options);
  document.addEventListener('touchmove', ({ touches: [now] }) => {
    if (start && now && Math.hypot(now.clientX - start.clientX, now.clientY - start.clientY) > TAP_PX) root.setAttribute('data-sliding', '');
  }, options);
  document.addEventListener('touchend', rest, options);
  document.addEventListener('touchcancel', rest, options);
}
