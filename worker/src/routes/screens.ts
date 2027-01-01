import { Hono, type Context } from 'hono';
import { addDays, PERIODS, SERIES_METRICS, type Period, type SeriesMetric } from '@panel/core';
import { analyzeRun, runThread } from '../coach/automatic';
import { coachClient } from '../coach/client';
import { isDate, localDate, localTime } from '../dates';
import type { AppEnv } from '../env';
import { readProfile } from '../db/profile';
import { activitiesBetween, allGoals, recentActivities, threadIdFor } from '../db/queries';
import { buildCalendar } from '../views/calendar';
import { buildGym } from '../views/gym';
import { buildProgress } from '../views/progress';
import { buildSeries } from '../views/series';
import { runPace } from '../views/run-pace';
import { activityView, raceDays, runVdots } from '../views/shared';
import { cardForCoach } from '../coach/blocks';
import type { ActivityRow } from '../db/rows';
import type { ActivityDetail } from '@panel/core';
import { buildSleep } from '../views/sleep';
import { buildToday } from '../views/today';
import { analysisNotice, waitForAnalysis } from '../sync/analysis-notice';
import { vapidKeys } from '../sync/vapid';

const MAX_CALENDAR_DAYS = 62;

export const screens = new Hono<AppEnv>()
  .get('/today', async (c) => {
    const date = c.req.query('date');
    if (date && !isDate(date)) return c.json({ error: 'invalid_date' }, 400);
    return c.json(await buildToday(c.env.DB, date ?? localDate(c.env.TIMEZONE), date ? undefined : localTime(c.env.TIMEZONE)));
  })
  .get('/sleep', async (c) => c.json(await buildSleep(c.env.DB, localDate(c.env.TIMEZONE))))
  .get('/progress', async (c) => c.json(await buildProgress(c.env.DB, localDate(c.env.TIMEZONE))))
  .get('/series', async (c) => {
    const { metric, period } = c.req.query();
    if (!SERIES_METRICS.includes(metric as SeriesMetric) || !PERIODS.includes(period as Period)) return c.json({ error: 'invalid_series' }, 400);
    return c.json(await buildSeries(c.env.DB, metric as SeriesMetric, period as Period, localDate(c.env.TIMEZONE)));
  })
  .get('/calendar', async (c) => {
    const { from, to } = c.req.query();
    if (!isDate(from) || !isDate(to) || to < from || addDays(from, MAX_CALENDAR_DAYS) < to) {
      return c.json({ error: 'invalid_range' }, 400);
    }
    return c.json(await buildCalendar(c.env.DB, from, to, localDate(c.env.TIMEZONE), { moves: false }));
  })
  .get('/calendar/day/:date', async (c) => {
    const date = c.req.param('date');
    if (!isDate(date)) return c.json({ error: 'invalid_date' }, 400);
    const [day] = await buildCalendar(c.env.DB, date, date, localDate(c.env.TIMEZONE));
    return c.json(day);
  })
  .get('/gym', async (c) => c.json(await buildGym(c.env.DB, localDate(c.env.TIMEZONE))))
  .get('/activities', async (c) => {
    const rows = await recentActivities(c.env.DB, 100);
    const views = await Promise.all(rows.map(async (r) => activityView(r, r.thread_id, await runPace(c.env.DB, r))));
    return c.json(views);
  })
  // Opening an activity only reads: its chat is created by Analizar or Charlar sobre esto (#50).
  .get('/activities/:id', async (c) => {
    const row = await c.env.DB.prepare('SELECT * FROM activities WHERE id = ?').bind(c.req.param('id')).first<ActivityRow>();
    if (!row) return c.json({ error: 'not_found' }, 404);
    const today = localDate(c.env.TIMEZONE);
    const card = async (name: string) => {
      const { part } = await cardForCoach(c.env.DB, `${name} ${row.id}`, today);
      return part.kind === 'block' ? part.block : null;
    };
    const threadId = await threadIdFor(c.env.DB, 'workout', row.id);
    const [series, hr] = row.sport === 'run' ? await Promise.all([card('series'), card('hr')]) : [null, null];
    const [dayRuns, profile, goals] = await Promise.all([activitiesBetween(c.env.DB, row.date, row.date), readProfile(c.env.DB), allGoals(c.env.DB)]);
    const vdots = runVdots(dayRuns, profile, raceDays(goals));
    const detail: ActivityDetail = {
      activity: activityView(row, threadId, await runPace(c.env.DB, row)), tempC: row.temp_c, aerobicTe: row.aerobic_te, vdot: vdots.get(row.id) ?? null,
      series, hr, threadId, analyzed: row.analyzed_at !== null,
    };
    return c.json(detail);
  })
  // Analizar, Charlar sobre esto and Ver análisis all land in the run's one chat.
  .post('/activities/:id/chat', async (c) => {
    const { analyze, note } = await c.req.json<{ analyze?: unknown; note?: unknown }>();
    const id = c.req.param('id');
    const client = coachClient(c.env);
    if (analyze === true && !client) return c.json({ error: 'ai_not_configured' }, 503);
    const threadId = await runThread(c.env.DB, id);
    if (!threadId) return c.json({ error: 'not_found' }, 404);
    if (analyze !== true) return c.json({ id: threadId });
    const writing = analyzeRun(c.env.DB, client!, id, localDate(c.env.TIMEZONE), typeof note === 'string' ? note.slice(0, 500) : undefined)
      .then(async () => {
        const keys = vapidKeys(c.env);
        if (keys) await analysisNotice(c.env.DB, keys, id, threadId).catch(() => false);
        return false;
      }, () => true);
    // Keeps writing if the phone locks or leaves the app halfway.
    keepAlive(c, writing);
    return c.json({ id: threadId, failed: await writing });
  })
  // The app says it went to the background while the analysis was being written.
  .post('/activities/:id/wait', async (c) => {
    await waitForAnalysis(c.env.DB, c.req.param('id'));
    return c.json({ ok: true });
  });

/** The execution context is missing when a test calls the app directly. */
function keepAlive(c: Context<AppEnv>, work: Promise<unknown>): void {
  try {
    c.executionCtx.waitUntil(work);
  } catch {
    // The request awaits the work anyway.
  }
}
