import { useCallback, useEffect, useRef, useState } from 'react';
import { setOffline, trackShown, useOffline } from './connection';
import { readSaved, saveAnswer } from './saved';

export class ApiError extends Error {
  constructor(public status: number, public body: unknown) {
    super(`HTTP ${status}`);
  }
}

// Past this, a read counts as no signal. Changes have no limit: the coach can take long to answer.
const READ_TIMEOUT_MS = 10_000;

let changing = 0;
/** True while a change is on its way to the server. */
export const changeOnItsWay = () => changing > 0;

/** A read that gets no answer means there is no signal; any answer, even an error, means there is. */
export async function api<T>(path: string, init: RequestInit = {}): Promise<T> {
  const reading = !init.method;
  if (!reading) changing++;
  try {
    const response = await fetch(`/api${path}`, {
      ...init,
      ...(reading && { signal: AbortSignal.timeout(READ_TIMEOUT_MS) }),
      credentials: 'same-origin',
      headers: { 'Content-Type': 'application/json', ...(init.headers ?? {}) },
    });
    const body = await response.json().catch((e: unknown) => {
      // Cut halfway, or a Wi-Fi sign-in page instead of the server.
      if (reading && response.ok) throw e;
      return null;
    });
    setOffline(false);
    if (response.status === 401 && !path.startsWith('/auth')) window.dispatchEvent(new Event('panel:signed-out'));
    if (!response.ok) throw new ApiError(response.status, body);
    return body as T;
  } catch (e) {
    if (reading && !(e instanceof ApiError)) setOffline(true);
    throw e;
  } finally {
    if (!reading) changing--;
  }
}

/** Asks ahead and saves the answer where useApi looks first, so the screen opens with it. */
export function prefetch(path: string): void {
  api(path).then((data) => saveAnswer(path, data)).catch(() => undefined);
}

/** `dataPath` says which request `data` answers: while a new path loads, it can still be the previous one's. */
type State<T> = { data: T | null; dataPath: string | null; error: string | null; loading: boolean; stale: boolean; settledTick: number };

/**
 * GET with the last good answer kept on the phone, so the app opens offline. It asks again when the signal is back.
 * `settled` is false from the moment you call `reload` until its answer, or its failure, is here.
 */
export function useApi<T>(path: string | null): State<T> & { settled: boolean; reload: () => void } {
  const cached = () => (path ? readSaved<T>(path) : null);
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

  useEffect(() => (path ? trackShown(path) : undefined), [path]);

  const reload = useCallback(() => setTick((t) => t + 1), []);
  const offline = useOffline();
  const wasOffline = useRef(offline);
  useEffect(() => {
    if (wasOffline.current && !offline) reload();
    wasOffline.current = offline;
  }, [offline, reload]);
  return { ...state, settled: state.settledTick === tick, reload };
}
