/** The exits the code waits for before taking something off the screen, in ms. Same values as styles/motion.css. */
export const QUICK_MS = 150;
export const FAST_MS = 250;
export const SLOW_MS = 400;
/** How long a check stays before giving its place back. */
export const CONFIRM_MS = 1500;

export const reducedMotion = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
