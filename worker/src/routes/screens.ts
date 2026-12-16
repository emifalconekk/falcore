import { Hono } from 'hono';
import { addDays, PERIODS, SERIES_METRICS, type Period, type SeriesMetric } from '@panel/core';
import { analyzeRun, runThread } from '../coach/automatic';
import { coachClient } from '../coach/client';
import { isDate, localDate, localTime } from '../dates';
import type { AppEnv } from '../env';
import { recentActivities, threadIdFor } from '../db/queries';
import { buildCalendar } from '../views/calendar';
import { buildGym } from '../views/gym';
import { buildProgress } from '../views/progress';
import { buildSeries } from '../views/series';
import { activityView } from '../views/shared';
import { buildSleep } from '../views/sleep';
import { buildToday } from '../views/today';

const MAX_CALENDAR_DAYS = 62;

export const screens = new Hono<AppEnv>()
  .get('/today', async (c) => {
    const date = c.req.query('date');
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
    const views = await Promise.all(rows.map(async (r) => activityView(r, await threadIdFor(c.env.DB, 'workout', r.id))));
    return c.json(views);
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
    const failed = await analyzeRun(c.env.DB, client!, id, localDate(c.env.TIMEZONE), typeof note === 'string' ? note.slice(0, 500) : undefined)
      .then(() => false, () => true);
    return c.json({ id: threadId, failed });
  });
