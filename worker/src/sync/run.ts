import { weeklySummary } from '../coach/automatic';
import { coachClient } from '../coach/client';
import { localDate, localTime } from '../dates';
import { dailyBackup } from './backup';
import type { Env } from '../env';
import { syncGarmin, syncOlderDays, type GarminSyncResult } from './garmin';
import { mcpCaller } from './mcp-client';
import { syncOpenGym } from './opengym';
import { reconcilePlan } from './plan-status';
import { sendDueNotice } from './notices';
import { vapidKeys } from './vapid';
import { syncRunDetail } from './run-detail';
import { syncRunFeel } from './run-feel';
import { syncRunTracks } from './run-tracks';
import { syncWeather } from './weather';

export type SyncReport = { garmin: GarminSyncResult | string; openGym: number | string; weather: number | string };

const GARMIN_DAYS = 3;
// First sync fills more history; 10 days keeps one run under the Workers subrequest limit.
const GARMIN_FIRST_DAYS = 10;
const OLDER_DAYS = 3;

export async function logged<T>(db: D1Database, source: string, task: () => Promise<T>): Promise<T | string> {
  try {
    const result = await task();
    await db.prepare('INSERT INTO sync_log (at, source, ok, detail) VALUES (?, ?, 1, ?)').bind(new Date().toISOString(), source, JSON.stringify(result)).run();
    return result;
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    await db.prepare('INSERT INTO sync_log (at, source, ok, detail) VALUES (?, ?, 0, ?)').bind(new Date().toISOString(), source, message).run();
    return `error: ${message}`;
  }
}

const notConfigured = (what: string) => Promise.reject(new Error(`${what} not configured`));

/** One sync of every source; each failure is logged and does not stop the others. */
export async function syncAll(env: Env, fetcher: typeof fetch = fetch): Promise<SyncReport> {
  const today = localDate(env.TIMEZONE);
  const hasDays = await env.DB.prepare('SELECT 1 FROM days LIMIT 1').first();
  const [garmin, openGym, weather] = await Promise.all([
    logged(env.DB, 'garmin', () =>
      env.GARMIN_URL && env.GARMIN_KEY ? syncGarmin(env.DB, mcpCaller(env.GARMIN_URL, env.GARMIN_KEY, fetcher), today, hasDays ? GARMIN_DAYS : GARMIN_FIRST_DAYS) : notConfigured('Garmin'),
    ),
    logged(env.DB, 'opengym', () =>
      env.OPENGYM_URL && env.OPENGYM_TOKEN ? syncOpenGym(env.DB, env.OPENGYM_URL, env.OPENGYM_TOKEN, fetcher) : notConfigured('openGym'),
    ),
    logged(env.DB, 'weather', () => syncWeather(env.DB, fetcher)),
  ]);
  if (env.GARMIN_URL && env.GARMIN_KEY) {
    await logged(env.DB, 'run_detail', () => syncRunDetail(env.DB, mcpCaller(env.GARMIN_URL!, env.GARMIN_KEY!, fetcher)));
  }
  await reconcilePlan(env.DB, today);
  await coachOnItsOwn(env, today);
  await phoneNotice(env, fetcher);
  await logged(env.DB, 'backup', () => dailyBackup(env.DB, env.BACKUPS, today));
  // Last: how a run felt, the map and the old days can wait for the next sync, the notices and the copy cannot.
  if (env.GARMIN_URL && env.GARMIN_KEY) {
    const call = mcpCaller(env.GARMIN_URL, env.GARMIN_KEY, fetcher);
    await logged(env.DB, 'run_feel', () => syncRunFeel(env.DB, call, today));
    await logged(env.DB, 'run_tracks', () => syncRunTracks(env.DB, call));
    await logged(env.DB, 'older_days', () => syncOlderDays(env.DB, call, OLDER_DAYS));
  }
  return { garmin, openGym, weather };
}

const SUMMARY_TIME = '20:00';

/** At most one notice per sync; only once the server has VAPID keys. */
async function phoneNotice(env: Env, fetcher: typeof fetch): Promise<void> {
  const keys = vapidKeys(env);
  if (!keys) return;
  await logged(env.DB, 'notice', () => sendDueNotice(env.DB, keys, { date: localDate(env.TIMEZONE), time: localTime(env.TIMEZONE) }, fetcher));
}

/** Sunday evening gets the week's summary. Runs are analyzed only when Emilio taps Analizar. Failures only get logged. */
async function coachOnItsOwn(env: Env, today: string): Promise<void> {
  const client = coachClient(env);
  if (!client) return;
  if (new Date(`${today}T12:00:00Z`).getUTCDay() === 0 && localTime(env.TIMEZONE) >= SUMMARY_TIME) {
    await logged(env.DB, 'coach', () => weeklySummary(env.DB, client, today));
  }
}
