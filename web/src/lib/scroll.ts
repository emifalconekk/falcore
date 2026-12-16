import { useEffect, useLayoutEffect, useRef } from 'react';
import { useLocation, useNavigationType } from 'react-router';

const RESTORE_FRAMES = 60;

/**
 * A new screen starts at the top with focus on its title; going back puts the scroll where it was.
 * Only screen changes count: a sheet or a filter in the address keeps the page in place.
 */
export function useScreenScroll() {
  const location = useLocation();
  const navigation = useNavigationType();
  const positions = useRef(new Map<string, number>());
  const keyRef = useRef(location.key);
  const lastPath = useRef(location.pathname);

  useEffect(() => {
    history.scrollRestoration = 'manual';
    const save = () => positions.current.set(keyRef.current, window.scrollY);
    window.addEventListener('scroll', save, { passive: true });
    return () => window.removeEventListener('scroll', save);
  }, []);

  useLayoutEffect(() => {
    keyRef.current = location.key;
    if (lastPath.current === location.pathname) {
      // A sheet opens over the same page: its entry keeps the page's scroll, for coming back to it.
      positions.current.set(location.key, window.scrollY);
      return;
    }
    lastPath.current = location.pathname;
    if (navigation !== 'POP') {
      window.scrollTo(0, 0);
      document.querySelector<HTMLElement>('main h1')?.focus({ preventScroll: true });
      return;
    }
    // Data from the cache may take a frame or two to give the page its height back.
    const target = positions.current.get(location.key) ?? 0;
    let frame = 0;
    const restore = () => {
      window.scrollTo(0, target);
      if (Math.abs(window.scrollY - target) > 2 && ++frame < RESTORE_FRAMES) requestAnimationFrame(restore);
    };
    restore();
  }, [location.key, location.pathname, navigation]);
}
