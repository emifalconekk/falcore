import { useLayoutEffect, useState } from 'react';

/** Smaller changes of the visible height are browser bars, not the keyboard. */
const KEYBOARD_MIN = 150;

/**
 * True while the on-screen keyboard is open. iOS does not resize the page for it: it covers the bottom and pushes
 * the page up, so the part left in view goes to CSS (`--view-top`, `--view-height`) for the screen to fit in it.
 * It can also push the page later without any event, so while the keyboard is open every frame is measured.
 */
export function useKeyboard(): boolean {
  const [open, setOpen] = useState(false);
  useLayoutEffect(() => {
    const view = window.visualViewport;
    if (!view) return;
    const root = document.documentElement;
    let frame = 0;
    const measure = () => {
      cancelAnimationFrame(frame);
      const isOpen = root.clientHeight - view.height > KEYBOARD_MIN;
      root.classList.toggle('keyboard', isOpen);
      root.style.setProperty('--view-top', `${view.offsetTop}px`);
      root.style.setProperty('--view-height', `${view.height}px`);
      setOpen(isOpen);
      if (isOpen) frame = requestAnimationFrame(measure);
    };
    measure();
    view.addEventListener('resize', measure);
    view.addEventListener('scroll', measure);
    return () => {
      cancelAnimationFrame(frame);
      view.removeEventListener('resize', measure);
      view.removeEventListener('scroll', measure);
      root.classList.remove('keyboard');
    };
  }, []);
  return open;
}
