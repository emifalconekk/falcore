import type { ActivityView, SeriesMetric } from '@panel/core';
import { useEffect } from 'react';
import { monthPath } from '../screens/CalendarMonth';
import { api, ApiError } from './api';
import { useOffline } from './connection';
import { todayDate } from './format';
import { readSaved, saveAnswer, savedAt } from './saved';

const FRESH_MS = 30 * 60_000;
// The screen that is opening asks for its own data first.
const START_DELAY_MS = 1500;
const LAST_RUNS = 5;
const LAST_CHATS = 10;
const CHARTS: SeriesMetric[] = ['vdot', 'km', 'sleepScore', 'hrv', 'restingHr', 'steps', 'weight'];

const screenPaths = () => [
  '/today', '/settings', monthPath(`${todayDate().slice(0, 8)}01`), `/calendar/day/${todayDate()}`, '/gym', '/progress', '/map', '/map/tracks', '/sleep',
  '/goals', '/sleep-goals', '/memory', ...CHARTS.map((metric) => `/series?metric=${metric}&period=month`),
];

/** Saves an answer unless a recent one is there. One that fails is skipped; without signal or session, it throws. */
async function keep<T>(path: string): Promise<T | null> {
  const at = savedAt(path);
  if (at && Date.now() - Date.parse(at) < FRESH_MS) return readSaved<T>(path);
  try {
    const data = await api<T>(path);
    saveAnswer(path, data);
    return data;
  } catch (e) {
    if (e instanceof ApiError && e.status !== 401) return null;
    throw e;
  }
}

/** One request at a time, so it never gets in the way of what is being used. */
async function downloadCopy(): Promise<void> {
  for (const path of screenPaths()) await keep(path);
  const runs = await keep<ActivityView[]>('/activities');
  for (const { id } of runs?.slice(0, LAST_RUNS) ?? []) await keep(`/activities/${id}`);
  const chats = await keep<{ id: string }[]>('/threads');
  for (const { id } of chats?.slice(0, LAST_CHATS) ?? []) await keep(`/threads/${id}`);
}

let downloading = false;
async function refreshCopy(): Promise<void> {
  if (downloading || document.hidden) return;
  downloading = true;
  try {
    // Asks the phone not to clear the copy when it runs low on space.
    void navigator.storage?.persist?.();
    await downloadCopy();
  } catch {
    // It tries again when the signal is back or the app is reopened.
  } finally {
    downloading = false;
  }
}

/** Keeps the main screens saved: when the app opens, when it comes back to the front and when the signal returns. */
export function useOfflineCopy(): void {
  const offline = useOffline();
  useEffect(() => {
    if (offline) return;
    const refresh = () => void refreshCopy();
    const timer = setTimeout(refresh, START_DELAY_MS);
    document.addEventListener('visibilitychange', refresh);
    return () => {
      clearTimeout(timer);
      document.removeEventListener('visibilitychange', refresh);
    };
  }, [offline]);
}
