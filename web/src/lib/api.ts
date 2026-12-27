import { useCallback, useEffect, useState } from 'react';

export class ApiError extends Error {
  constructor(public status: number, public body: unknown) {
    super(`HTTP ${status}`);
  }
}

export async function api<T>(path: string, init: RequestInit = {}): Promise<T> {
  const response = await fetch(`/api${path}`, {
    ...init,
    credentials: 'same-origin',
    headers: { 'Content-Type': 'application/json', ...(init.headers ?? {}) },
  });
  const body = await response.json().catch(() => null);
  if (response.status === 401 && !path.startsWith('/auth')) window.dispatchEvent(new Event('panel:signed-out'));
  if (!response.ok) throw new ApiError(response.status, body);
  return body as T;
}

export const CACHE_PREFIX = 'panel:';

/** Keeps an answer for the next time the app opens. With no room left, the saved ones make way; the app works without them. */
export function saveAnswer(path: string, data: unknown): void {
  const save = () => localStorage.setItem(CACHE_PREFIX + path, JSON.stringify(data));
  try {
    save();
  } catch {
    Object.keys(localStorage).filter((key) => key.startsWith(CACHE_PREFIX)).forEach((key) => localStorage.removeItem(key));
    try {
      save();
    } catch {
      // Private mode or a very large answer: it just is not there offline.
    }
  }
}

/** Asks ahead and saves the answer where useApi looks first, so the screen opens with it. */
export function prefetch(path: string): void {
  api(path).then((data) => saveAnswer(path, data)).catch(() => undefined);
}

/** `dataPath` says which request `data` answers: while a new path loads, it can still be the previous one's. */
type State<T> = { data: T | null; dataPath: string | null; error: string | null; loading: boolean; stale: boolean; settledTick: number };

/**
 * GET with the last good answer kept in localStorage, so the app opens offline.
 * `settled` is false from the moment you call `reload` until its answer, or its failure, is here.
 */
export function useApi<T>(path: string | null): State<T> & { settled: boolean; reload: () => void } {
  const cached = () => {
    if (!path) return null;
    const raw = localStorage.getItem(CACHE_PREFIX + path);
    return raw ? (JSON.parse(raw) as T) : null;
  };
  const [state, setState] = useState<State<T>>(() => ({ data: cached(), dataPath: path, error: null, loading: true, stale: true, settledTick: -1 }));
  const [tick, setTick] = useState(0);

  useEffect(() => {
    if (!path) return;
    let alive = true;
    // A new path shows its own saved answer first (a prefetch may have left one); else the last one stays.
    setState((s) => {
      const saved = cached();
      return saved ? { ...s, data: saved, dataPath: path, error: null, loading: true } : { ...s, error: null, loading: true };
    });
    api<T>(path)
      .then((data) => {
        if (alive) setState({ data, dataPath: path, error: null, loading: false, stale: false, settledTick: tick });
        saveAnswer(path, data);
      })
      .catch((e: unknown) => {
        if (alive) setState((s) => ({ ...s, loading: false, stale: true, settledTick: tick, error: e instanceof Error ? e.message : 'Error' }));
      });
    return () => {
      alive = false;
    };
  }, [path, tick]);

  const reload = useCallback(() => setTick((t) => t + 1), []);
  return { ...state, settled: state.settledTick === tick, reload };
}
