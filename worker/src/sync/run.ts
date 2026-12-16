import { weeklySummary } from '../coach/automatic';
import { coachClient } from '../coach/client';
import { localDate } from '../dates';
import { dailyBackup } from './backup';
import type { Env } from '../env';
import { syncGarmin, type GarminSyncResult } from './garmin';
import { mcpCaller } from './mcp-client';
import { syncOpenGym } from './opengym';
import { reconcilePlan } from './plan-status';
import { sendWeatherNotice } from './notify';
import { syncRunDetail } from './run-detail';
import { syncWeather } from './weather';

export type SyncReport = { garmin: GarminSyncResult | string; openGym: number | string; weather: number | string };

const GARMIN_DAYS = 3;
// First sync fills more history; 10 days keeps one run under the Workers subrequest limit.
const GARMIN_FIRST_DAYS = 10;

async function logged<T>(db: D1Database, source: string, task: () => Promise<T>): Promise<T | string> {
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
  await eveningWeatherNotice(env, today, fetcher);
  await logged(env.DB, 'backup', () => dailyBackup(env.DB, env.BACKUPS, today));
  return { garmin, openGym, weather };
}

const SUMMARY_HOUR = 20;

function localHour(timezone: string): number {
  return Number(new Intl.DateTimeFormat('en-GB', { timeZone: timezone, hour: '2-digit', hourCycle: 'h23' }).format(new Date()));
}

const NOTICE_HOUR = 20;

/** At 20:00, a notice if tomorrow's run has a weather alert; only once the server has VAPID keys. */
async function eveningWeatherNotice(env: Env, today: string, fetcher: typeof fetch): Promise<void> {
  if (!env.VAPID_PUBLIC_KEY || !env.VAPID_PRIVATE_KEY || !env.VAPID_SUBJECT || localHour(env.TIMEZONE) !== NOTICE_HOUR) return;
  const keys = { publicKey: env.VAPID_PUBLIC_KEY, privateKey: env.VAPID_PRIVATE_KEY, subject: env.VAPID_SUBJECT };
  await logged(env.DB, 'notice', () => sendWeatherNotice(env.DB, keys, today, fetcher));
}

/** Sunday evening gets the week's summary. Runs are analyzed only when Emilio taps Analizar. Failures only get logged. */
async function coachOnItsOwn(env: Env, today: string): Promise<void> {
  const client = coachClient(env);
  if (!client) return;
  if (new Date(`${today}T12:00:00Z`).getUTCDay() === 0 && localHour(env.TIMEZONE) >= SUMMARY_HOUR) {
    await logged(env.DB, 'coach', () => weeklySummary(env.DB, client, today));
  }
}
