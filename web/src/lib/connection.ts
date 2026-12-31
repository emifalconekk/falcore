// Whether the server can be reached, learned from the requests themselves: a phone with bars can still have no internet.
import { useSyncExternalStore } from 'react';
import { savedAt } from './saved';

let offline = !navigator.onLine;
const listeners = new Set<() => void>();
const notify = () => listeners.forEach((listener) => listener());
const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => void listeners.delete(listener);
};

export function setOffline(next: boolean): void {
  if (offline === next) return;
  offline = next;
  notify();
}

export const useOffline = () => useSyncExternalStore(subscribe, () => offline);

const shown = new Set<{ path: string }>();

/** Says that `path`'s answer is on screen; returns how to take it back. */
export function trackShown(path: string): () => void {
  const entry = { path };
  shown.add(entry);
  notify();
  return () => {
    shown.delete(entry);
    notify();
  };
}

/** When the oldest answer on screen was saved. */
const oldestShown = () => [...shown].map(({ path }) => savedAt(path)).filter((at) => at !== null).sort()[0] ?? null;

export const useOldestShown = () => useSyncExternalStore(subscribe, oldestShown);
