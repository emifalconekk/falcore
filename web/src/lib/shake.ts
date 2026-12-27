import { reducedMotion } from './durations';

/** Shakes a field that was wrong, once per try. The message says what to fix; this only points at where. */
export function shake(field: HTMLElement | null): void {
  if (!field || reducedMotion()) return;
  const easing = 'cubic-bezier(.22,1,.36,1)';
  field.animate([
    { transform: 'none', easing },
    { transform: 'translateX(6px)', offset: 0.29, easing },
    { transform: 'translateX(-6px)', offset: 0.57, easing },
    { transform: 'translateX(4px)', offset: 0.79, easing },
    { transform: 'none' },
  ], { duration: 280 });
}
