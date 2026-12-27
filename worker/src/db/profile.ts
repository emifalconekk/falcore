import { weekdayOf, type WarmupRules, type ZoneFloors } from '@panel/core';

/** The athlete's personal settings. Stored in D1, loaded from the git-ignored personal/ folder. */
export type Profile = {
  maxHr: number;
  zoneFloors: ZoneFloors;
  easyHr: readonly [number, number];
  paceAtHr: number;
  warmup: WarmupRules;
  gymSplit: Partial<Record<'mon' | 'tue' | 'wed' | 'thu' | 'fri' | 'sat' | 'sun', string>>;
  vdotCalibration: number;
};

/** Neutral defaults so a fresh database works before the personal import. */
export const DEFAULT_PROFILE: Profile = {
  maxHr: 190,
  zoneFloors: [120, 140, 160, 175],
  easyHr: [120, 140],
  paceAtHr: 140,
  warmup: { streetTrotMinutes: 10, easyHr: [120, 140], treadmillWalk: 'caminata suave' },
  gymSplit: {},
  vdotCalibration: 1,
};

export async function readSetting<T>(db: D1Database, key: string): Promise<T | null> {
  const row = await db.prepare('SELECT value FROM settings WHERE key = ?').bind(key).first<{ value: string }>();
  return row ? (JSON.parse(row.value) as T) : null;
}

export async function writeSetting(db: D1Database, key: string, value: unknown): Promise<void> {
  await db
    .prepare('INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT (key) DO UPDATE SET value = excluded.value')
    .bind(key, JSON.stringify(value))
    .run();
}

export async function readProfile(db: D1Database): Promise<Profile> {
  return { ...DEFAULT_PROFILE, ...((await readSetting<Partial<Profile>>(db, 'profile')) ?? {}) };
}

const WEEKDAY_KEYS = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'] as const;

/** The gym routine that day of the week asks for, if any. */
export const gymOn = (profile: Profile, date: string): string | null => profile.gymSplit[WEEKDAY_KEYS[weekdayOf(date)]!] ?? null;
