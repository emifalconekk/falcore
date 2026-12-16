import { readMessages, textOf } from '../coach/thread';
import {
  addDays,
  alertsByDay,
  bestRunWindow,
  loadSeries,
  mondayOf,
  weekdayOf,
  type EasyPace,
  type HourForecast,
  type DayTrend,
  type TodayView,
  type WeatherAlert,
} from '@panel/core';
import { moveOptions } from '../db/plan-moves';
import { readProfile, readSetting, type Profile } from '../db/profile';
import { activitiesBetween, allGoals, daysBetween, gymBetween, lastSyncAt, planBetween, threadIdFor } from '../db/queries';
import type { ActivityRow, DayRow, PlanRow } from '../db/rows';
import { currentVdot, easyPaceOf, goalView, raceDates, sessionView } from './shared';

const WEEKDAY_KEYS = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'] as const;

function average(values: (number | null)[]): number | null {
  const present = values.filter((v): v is number => v !== null);
  return present.length ? present.reduce((a, b) => a + b, 0) / present.length : null;
}

function dailyLoads(runs: ActivityRow[], from: string, to: string) {
  const byDate = new Map<string, number>();
  for (const r of runs) byDate.set(r.date, (byDate.get(r.date) ?? 0) + (r.training_load ?? 0));
  const days = [];
  for (let d = from; d <= to; d = addDays(d, 1)) days.push({ date: d, load: byDate.get(d) ?? 0 });
  return days;
}

function widgets(day: DayRow | undefined, lastWeek: DayRow[], vdot: number | null, loadRatio: number | null): TodayView['widgets'] {
  return {
    sleepScore: day?.sleep_score ?? null,
    sleepHours: day?.sleep_seconds ? day.sleep_seconds / 3600 : null,
    bodyBattery: day?.body_battery_high ?? null,
    restingHr: day?.resting_hr ?? null,
    restingHrBaseline: average(lastWeek.map((d) => d.resting_hr)),
    hrv: day?.hrv_last_night ?? null,
    hrvWeekly: day?.hrv_weekly ?? null,
    hrvRange: day?.hrv_balanced_low && day.hrv_balanced_high ? [day.hrv_balanced_low, day.hrv_balanced_high] : null,
    vdot,
    loadRatio,
    steps: day?.steps ?? null,
  };
}

const TREND_DAYS = 14;
const WEIGHT_DAYS = 120;

const hours = (seconds: number | null) => (seconds === null ? null : seconds / 3600);

function weekOf(monday: string, plan: PlanRow[], runs: ActivityRow[]): TodayView['week'] {
  return Array.from({ length: 7 }, (_, i) => {
    const date = addDays(monday, i);
    const planned = plan.find((p) => p.date === date);
    const meters = runs.filter((r) => r.date === date && r.sport === 'run').reduce((sum, r) => sum + (r.distance_m ?? 0), 0);
    return { date, kind: planned?.kind ?? null, status: planned?.status ?? null, km: Math.round(meters / 100) / 10 };
  });
}

const VERDICT_MAX = 140;

/** The analysis's first sentence, plain, for the Today card. */
async function verdictOf(db: D1Database, threadId: string): Promise<string | null> {
  const reply = (await readMessages(db, threadId)).find((m) => m.role === 'assistant' && !m.stored.hidden);
  const text = reply ? textOf(reply.stored.blocks).replace(/\*\*|^#+\s*|^[-*]\s+/gm, '').trim() : '';
  const sentence = /^[^\n]*?[.!?](?=\s|$)/.exec(text)?.[0] ?? text.split('\n')[0] ?? '';
  return sentence ? sentence.slice(0, VERDICT_MAX) : null;
}

/** The watch's average pace; none on a treadmill, where the watch runs slow. */
function watchPace(run: ActivityRow): number | null {
  if (run.surface === 'treadmill' || !run.duration_s || !run.distance_m) return null;
  return Math.round(run.duration_s / (run.distance_m / 1000));
}

async function lastRunOf(db: D1Database, runs: ActivityRow[]): Promise<TodayView['lastRun']> {
  const r = runs.filter((a) => a.sport === 'run' && a.distance_m).at(-1);
  if (!r) return null;
  const km = r.distance_m! / 1000;
  const threadId = await threadIdFor(db, 'workout', r.id);
  const analyzed = r.analyzed_at !== null;
  return {
    threadId, analyzed, verdict: analyzed && threadId ? await verdictOf(db, threadId) : null,
    id: r.id, date: r.date, name: r.name, km: Math.round(km * 100) / 100, durationSec: r.duration_s ?? 0,
    paceSecPerKm: watchPace(r),
    avgHr: r.avg_hr, load: r.training_load, aerobicTe: r.aerobic_te, vdot: r.effective_vdot,
  };
}

function trend(d: DayRow): DayTrend {
  return {
    date: d.date,
    sleepScore: d.sleep_score,
    sleepHours: d.sleep_seconds ? d.sleep_seconds / 3600 : null,
    bedtime: d.sleep_start?.slice(11, 16) ?? null,
    hrv: d.hrv_last_night,
    hrvLow: d.hrv_balanced_low,
    hrvHigh: d.hrv_balanced_high,
    restingHr: d.resting_hr,
    batteryHigh: d.body_battery_high,
    batteryLow: d.body_battery_low,
    batteryCharged: d.body_battery_charged,
    steps: d.steps,
    deepHours: hours(d.deep_seconds),
    remHours: hours(d.rem_seconds),
    lightHours: hours(d.light_seconds),
    awakeHours: hours(d.awake_seconds),
    wake: d.sleep_end?.slice(11, 16) ?? null,
    calories: d.calories_total,
    caloriesActive: d.calories_active,
    hrvWeekly: d.hrv_weekly,
  };
}

/** Whether today's synced run was analyzed, and the verdict's first sentence once it was. */
async function finishedOf(db: D1Database, run: ActivityRow | undefined): Promise<NonNullable<TodayView['upcoming']>['finished']> {
  if (!run) return undefined;
  const analyzed = run.analyzed_at !== null;
  const threadId = analyzed ? await threadIdFor(db, 'workout', run.id) : null;
  const km = (run.distance_m ?? 0) / 1000;
  return {
    analyzed, verdict: threadId ? await verdictOf(db, threadId) : null,
    km: Math.round(km * 100) / 100, durationSec: run.duration_s ?? 0,
    paceSecPerKm: watchPace(run), avgHr: run.avg_hr,
  };
}

/** Today's run, kept for the rest of the day once done so it can be analyzed; tomorrow's when today has none. */
async function upcomingRun(db: D1Database, plan: PlanRow[], runs: ActivityRow[], today: string, profile: Profile, alerts: Record<string, WeatherAlert[]>, easyPace?: EasyPace): Promise<TodayView['upcoming']> {
  const todays = plan.find((p) => p.date === today && (p.status === 'planned' || (p.status === 'done' && p.activity_id)));
  const row = todays ?? plan.find((p) => p.date === addDays(today, 1) && p.status === 'planned');
  if (!row) return null;
  const finished = row.status === 'done' ? await finishedOf(db, runs.find((r) => r.id === row.activity_id)) : undefined;
  return {
    day: todays ? 'today' : 'tomorrow',
    session: sessionView(row, profile, easyPace),
    alerts: alerts[row.date] ?? [],
    moveOptions: row.status === 'done' ? [] : await moveOptions(db, row, today, alerts),
    ...(finished && { finished }),
  };
}

// Time to get ready: an hour that starts sooner than this is already gone for a run.
const LEAD_MINUTES = 60;

function minutesOf(hhmm: string): number {
  const [h, m] = hhmm.split(':').map(Number) as [number, number];
  return h * 60 + m;
}

/** Today's best among the hours still ahead; with none left, tomorrow's best. `now` is HH:MM, omitted to see the whole day. */
function bestHourFrom(forecast: HourForecast[], today: string, now?: string): TodayView['bestHour'] {
  const ahead = forecast.filter((h) => h.time.startsWith(today) && (!now || minutesOf(h.time.slice(11, 16)) > minutesOf(now) + LEAD_MINUTES));
  const todayBest = bestRunWindow(ahead);
  const best = todayBest ?? (now ? bestRunWindow(forecast.filter((h) => h.time.startsWith(addDays(today, 1)))) : null);
  if (!best) return null;
  return { time: best.time.slice(11, 16), tempC: best.tempC, ...(best.dewC !== undefined && { dewC: best.dewC }), ...(!todayBest && { tomorrow: true as const }) };
}

export async function buildToday(db: D1Database, today: string, now?: string): Promise<TodayView> {
  const profile = await readProfile(db);
  const tomorrow = addDays(today, 1);
  const weekStart = mondayOf(today);
  const [days, runs, gym, plan, goals, syncAt, forecast, weekPlan, weights] = await Promise.all([
    daysBetween(db, addDays(today, -28), today),
    activitiesBetween(db, addDays(today, -60), today),
    gymBetween(db, today, today),
    planBetween(db, today, tomorrow),
    allGoals(db),
    lastSyncAt(db),
    readSetting<HourForecast[]>(db, 'forecast'),
    planBetween(db, weekStart, addDays(weekStart, 6)),
    db.prepare('SELECT date, kg FROM weights WHERE date BETWEEN ? AND ? ORDER BY date').bind(addDays(today, -WEIGHT_DAYS), today).all<{ date: string; kg: number }>(),
  ]);
  const day = days.find((d) => d.date === today);
  const vdot = currentVdot(runs, today, profile, raceDates(goals));
  const loadRatio = loadSeries(dailyLoads(runs, addDays(today, -60), today)).at(-1)?.ratio ?? null;
  const runRow = plan.find((p) => p.date === today);
  const gymName = profile.gymSplit[WEEKDAY_KEYS[weekdayOf(today)]!];
  const burned = day?.calories_total ?? null;
  const isSunday = weekdayOf(today) === 0;
  const easyPace = easyPaceOf(vdot);
  const upcoming = await upcomingRun(db, plan, runs, today, profile, alertsByDay(forecast ?? []), easyPace);

  return {
    date: today,
    isSunday,
    sync: { lastAt: syncAt, hasToday: day !== undefined },
    widgets: widgets(day, days.filter((d) => d.date > addDays(today, -7)), vdot, loadRatio),
    run: runRow ? sessionView(runRow, profile, easyPace) : null,
    upcoming,
    gym: gymName ? { name: gymName, done: gym.length > 0 } : null,
    bestHour: runRow ? bestHourFrom(forecast ?? [], today, now) : null,
    calories: { burned },
    caloriesByActivity: runs
      .filter((r) => r.date === today && r.calories !== null)
      .sort((a, b) => b.calories! - a.calories!)
      .map((r) => ({ name: r.name, sport: r.sport, kcal: r.calories! })),
    goals: goals.map((g) => goalView(g, vdot)),
    weeklySummary: isSunday ? { weekStart, threadId: await threadIdFor(db, 'week', weekStart) } : null,
    history: days.filter((d) => d.date > addDays(today, -TREND_DAYS)).map(trend),
    week: weekOf(weekStart, weekPlan, runs),
    lastRun: await lastRunOf(db, runs),
    weight: weights.results,
  };
}
