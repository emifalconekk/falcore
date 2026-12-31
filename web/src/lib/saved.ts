// The last good answer of each request, kept on the phone so the app opens without signal.
const PREFIX = 'panel:';
const DATES_KEY = 'panel-saved-at';

const savedPaths = () => Object.keys(localStorage).filter((key) => key.startsWith(PREFIX)).map((key) => key.slice(PREFIX.length));
const savedDates = () => JSON.parse(localStorage.getItem(DATES_KEY) ?? '{}') as Record<string, string>;

export function readSaved<T>(path: string): T | null {
  const raw = localStorage.getItem(PREFIX + path);
  return raw ? (JSON.parse(raw) as T) : null;
}

/** When the answer was saved, in ISO; null if it is not there. */
export function savedAt(path: string): string | null {
  return savedDates()[path] ?? null;
}

export const hasSavedAnswers = () => savedPaths().length > 0;

/** Makes room by dropping the oldest answer; false when only `keep` is left. */
function dropOldest(keep: string): boolean {
  const dates = savedDates();
  const [oldest] = savedPaths().filter((path) => path !== keep).sort((a, b) => (dates[a] ?? '').localeCompare(dates[b] ?? ''));
  if (oldest === undefined) return false;
  localStorage.removeItem(PREFIX + oldest);
  return true;
}

/** Keeps an answer for the next time the app opens. With no room left, the oldest ones make way. */
export function saveAnswer(path: string, data: unknown): void {
  const text = JSON.stringify(data);
  do {
    try {
      localStorage.setItem(PREFIX + path, text);
      const dates = savedDates();
      const kept = savedPaths().filter((p) => dates[p]).map((p) => [p, dates[p]]);
      localStorage.setItem(DATES_KEY, JSON.stringify({ ...Object.fromEntries(kept), [path]: new Date().toISOString() }));
      return;
    } catch {
      // Private mode or a very large answer ends with nothing left to drop: it just is not there offline.
    }
  } while (dropOldest(path));
}

/** Without a session, nothing personal stays on the phone. */
export function forgetSaved(): void {
  savedPaths().forEach((path) => localStorage.removeItem(PREFIX + path));
  localStorage.removeItem(DATES_KEY);
}
