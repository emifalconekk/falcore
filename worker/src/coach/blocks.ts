// The coach asks for a block by name; the panel builds it from stored data, so tables and charts are never invented.
import {
  addDays, forecastByDay, paceAtHr, PERIODS, SERIES_METRICS, splitMarkers, steadyHr, minutesAbove, workSpeed,
  type ChatAction, type ChatPart, type HourForecast, type Marker, type PanelBlock, type Period, type RunCompare, type SeriesMetric, type WeekDay,
} from '@panel/core';
import { isDate } from '../dates';
import { exerciseName, exerciseSessions, gymNames } from '../db/gym';
import { moveCheckFor } from '../db/plan-moves';
import { readProfile, readSetting } from '../db/profile';
import { activitiesBetween, daysBetween, gymBetween, planBetween } from '../db/queries';
import type { ActivityRow, PlanRow } from '../db/rows';
import { readRunDetail } from '../db/run-detail';
import { buildSeries } from '../views/series';
import { currentVdot } from '../views/shared';

const NOT_BUILT = 'No se pudo armar ese bloque.';
const NO_DETAIL = 'Esta corrida no tiene vueltas ni FC guardadas.';
const HR_POINTS = 120;
class Missing extends Error {}

const WEEKDAYS = ['dom', 'lun', 'mar', 'mié', 'jue', 'vie', 'sáb'];
const WEEKDAYS_LONG = ['Domingo', 'Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado'];
const MONTHS = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'set', 'oct', 'nov', 'dic'];
const dayOf = (date: string) => new Date(`${date}T12:00:00Z`).getUTCDay();
const shortDay = (date: string) => `${Number(date.slice(8))} ${MONTHS[Number(date.slice(5, 7)) - 1]}`;
const weekdayDay = (date: string) => `${WEEKDAYS[dayOf(date)]} ${shortDay(date)}`;

const TREND: Record<SeriesMetric, { title: string; unit: string }> = {
  vdot: { title: 'VDOT', unit: '' },
  hrv: { title: 'HRV', unit: 'ms' },
  restingHr: { title: 'FC en reposo', unit: 'lpm' },
  sleepScore: { title: 'Puntaje de sueño', unit: '' },
  steps: { title: 'Pasos', unit: '' },
  weight: { title: 'Peso', unit: 'kg' },
  km: { title: 'Km corridos', unit: 'km' },
};
const PERIOD_TITLE: Record<Period, string> = { week: 'última semana', month: 'último mes', year: 'último año', all: 'todo el historial' };

const SIMILAR_DAYS = 90;
const SIMILAR_RANGE = 0.2;
const SIMILAR_MAX = 5;

function similarRuns(current: ActivityRow, runs: ActivityRow[]): RunCompare[] {
  const km = (current.distance_m ?? 0) / 1000;
  return runs
    .filter((r) => r.sport === current.sport && r.distance_m !== null && Math.abs(r.distance_m / 1000 - km) <= km * SIMILAR_RANGE)
    .sort((a, b) => b.date.localeCompare(a.date))
    .slice(0, SIMILAR_MAX)
    .map((r) => ({
      date: r.date,
      km: r.distance_m! / 1000,
      // A treadmill run's average pace is the watch's, which runs slow there.
      paceSec: r.duration_s && r.surface !== 'treadmill' ? Math.round(r.duration_s / (r.distance_m! / 1000)) : null,
      avgHr: r.avg_hr,
      tempC: r.temp_c,
      current: r.id === current.id,
    }));
}

type TreadmillSpeed = NonNullable<Extract<PanelBlock, { type: 'series' }>['treadmill']>;

/** The speed the athlete said or, without it, the one the plan asked for; null when neither is known. */
async function treadmillSpeed(db: D1Database, run: ActivityRow): Promise<TreadmillSpeed | null> {
  if (run.treadmill_kmh) return { kmh: [run.treadmill_kmh, run.treadmill_kmh], from: 'athlete' };
  const session = await db.prepare('SELECT detail FROM plan_sessions WHERE activity_id = ?').bind(run.id).first<{ detail: string }>();
  const planned = session ? workSpeed(JSON.parse(session.detail)) : null;
  return planned ? { kmh: planned, from: 'plan' } : null;
}

type Builder = (db: D1Database, args: string[], today: string) => Promise<PanelBlock>;

const BLOCKS: Record<string, Builder> = {
  trend: async (db, [metric, period = 'month'], today) => {
    if (!(SERIES_METRICS as readonly string[]).includes(metric!) || !(PERIODS as readonly string[]).includes(period)) throw new Missing(NOT_BUILT);
    const series = await buildSeries(db, metric as SeriesMetric, period as Period, today);
    if (!series.points.some((p) => p.value !== null)) throw new Missing(`Todavía no hay datos de ${TREND[metric as SeriesMetric].title}.`);
    const { title, unit } = TREND[metric as SeriesMetric];
    return { type: 'trend', metric: metric as SeriesMetric, title: `${title} · ${PERIOD_TITLE[period as Period]}`, unit, points: series.points };
  },
  forecast: async (db, [date]) => {
    const day = forecastByDay((await readSetting<HourForecast[]>(db, 'forecast')) ?? []).find((d) => d.date === date);
    if (!day) throw new Missing('No hay pronóstico guardado para ese día.');
    return {
      type: 'forecast',
      title: `${WEEKDAYS_LONG[dayOf(day.date)]} ${Number(day.date.slice(8))} · por hora`,
      hours: day.hours.map((h) => ({ time: h.time, tempC: h.tempC, dewC: h.dewC })),
      best: day.best?.time ?? null,
    };
  },
  night: async (db, [date]) => {
    if (!isDate(date)) throw new Missing(NOT_BUILT);
    const [d] = await daysBetween(db, date, date);
    if (!d || d.deep_seconds === null || d.light_seconds === null || d.rem_seconds === null) throw new Missing('Garmin no mandó las fases de esa noche.');
    const hours = (s: number | null) => (s ?? 0) / 3600;
    return { type: 'night', title: `Fases de la noche del ${shortDay(date)}`, stages: { deep: hours(d.deep_seconds), light: hours(d.light_seconds), rem: hours(d.rem_seconds), awake: hours(d.awake_seconds) } };
  },
  series: async (db, [id]) => {
    const detail = await readRunDetail(db, id ?? '');
    const work = detail?.segments.filter((s) => s.kind === 'work') ?? [];
    if (!work.length) throw new Missing(NO_DETAIL);
    const onTreadmill = detail!.run.surface === 'treadmill';
    return {
      type: 'series',
      title: `Series · ${detail!.run.name}`,
      ...(onTreadmill && { treadmill: await treadmillSpeed(db, detail!.run) }),
      reps: work.map((s, i) => ({
        n: i + 1, seconds: s.seconds, meters: s.meters,
        paceSecKm: s.meters > 0 && !onTreadmill ? Math.round(s.seconds / (s.meters / 1000)) : null,
        avgHr: s.avgHr, steadyHr: steadyHr(detail!.samples, s.start, s.start + s.seconds), maxHr: s.maxHr,
      })),
    };
  },
  hr: async (db, [id]) => {
    const [detail, profile] = await Promise.all([readRunDetail(db, id ?? ''), readProfile(db)]);
    const withHr = detail?.samples.filter((s) => s.hr !== null) ?? [];
    if (!withHr.length) throw new Missing(NO_DETAIL);
    const every = Math.ceil(withHr.length / HR_POINTS);
    const pace = detail!.run.surface === 'treadmill' ? null : paceAtHr(detail!.samples, profile.paceAtHr);
    return {
      type: 'hr',
      title: `FC durante la corrida · ${detail!.run.name}`,
      points: withHr.filter((_, i) => i % every === 0).map((s) => ({ t: s.t, hr: s.hr! })),
      ceiling: profile.easyHr[1],
      minutesAbove: Math.round(minutesAbove(detail!.samples, profile.easyHr[1]) * 10) / 10,
      paceAtHr: pace === null ? null : { hr: profile.paceAtHr, secKm: pace },
    };
  },
  similar: async (db, [id]) => {
    const current = await db.prepare('SELECT * FROM activities WHERE id = ?').bind(id ?? '').first<ActivityRow>();
    if (!current) throw new Missing(NOT_BUILT);
    const runs = similarRuns(current, await activitiesBetween(db, addDays(current.date, -SIMILAR_DAYS), current.date));
    if (runs.length < 2) throw new Missing('No hay corridas parecidas en los últimos 90 días.');
    return { type: 'similar', title: `Comparada con ${runs.length - 1} parecida${runs.length > 2 ? 's' : ''}`, runs };
  },
  gym: async (db, [id], today) => {
    const sessions = await exerciseSessions(db, id ?? '', today);
    if (!sessions.length) throw new Missing('No hay sesiones de ese ejercicio en openGym.');
    return { type: 'gym', title: `${exerciseName(await gymNames(db), id!)} · últimas sesiones`, sessions };
  },
  week: async (db, [monday], today) => {
    if (!isDate(monday) || dayOf(monday) !== 1) throw new Missing(NOT_BUILT);
    const sunday = addDays(monday, 6);
    const [plan, gym, days, runs, profile] = await Promise.all([
      planBetween(db, monday, sunday), gymBetween(db, monday, sunday), daysBetween(db, monday, sunday), activitiesBetween(db, '0000-01-01', sunday), readProfile(db),
    ]);
    const week: WeekDay[] = Array.from({ length: 7 }, (_, i) => {
      const date = addDays(monday, i);
      const session = plan.find((p) => p.date === date);
      return { date, run: session ? session.status : null, gym: gym.some((g) => g.date === date) };
    });
    const before = currentVdot(runs, addDays(monday, -1), profile);
    const after = currentVdot(runs, sunday < today ? sunday : today, profile);
    const slept = days.map((d) => d.sleep_seconds).filter((s): s is number => s !== null);
    return {
      type: 'week',
      title: `Semana del ${shortDay(monday)} al ${shortDay(sunday)}`,
      days: week,
      runs: { done: plan.filter((p) => p.status === 'done').length, planned: plan.length },
      gym: gym.length,
      vdot: before !== null && after !== null ? { from: before, to: after } : null,
      sleepHours: slept.length ? slept.reduce((a, b) => a + b, 0) / slept.length / 3600 : null,
    };
  },
};

/** Actions are offered only when the code would carry them out; otherwise the card does not appear. */
async function buildAction(db: D1Database, [sessionId, target]: string[], name: string, today: string): Promise<ChatAction | null> {
  const run = await db.prepare('SELECT * FROM plan_sessions WHERE id = ?').bind(sessionId ?? '').first<PlanRow>();
  if (!run || run.status !== 'planned') return null;
  if (name === 'watch' && (target === 'street' || target === 'treadmill')) {
    return { type: 'watch', sessionId: run.id, surface: target, title: `${run.title} · ${weekdayDay(run.date)}`, state: 'pending' };
  }
  if (name === 'move' && isDate(target) && (await moveCheckFor(db, run, target, today)).ok) {
    return { type: 'move', sessionId: run.id, from: run.date, to: target, title: run.title, state: 'pending' };
  }
  return null;
}

const markerText = (marker: Marker) => `[[${marker.what} ${[marker.name, ...marker.args].join(' ')}]]`;

async function blockPart(db: D1Database, marker: Marker, today: string): Promise<ChatPart> {
  const build = Object.hasOwn(BLOCKS, marker.name) ? BLOCKS[marker.name]! : null;
  if (!build) return { kind: 'missing', text: NOT_BUILT };
  try {
    return { kind: 'block', block: await build(db, marker.args, today) };
  } catch (error) {
    return { kind: 'missing', text: error instanceof Missing ? error.message : NOT_BUILT, marker: markerText(marker) };
  }
}

async function partFor(db: D1Database, marker: Marker, today: string): Promise<ChatPart | null> {
  if (marker.what === 'action') {
    const action = await buildAction(db, marker.args, marker.name, today);
    return action && { kind: 'action', action };
  }
  return blockPart(db, marker, today);
}

/** What the coach reads before writing about a card: the same data the card shows, or why it is missing. */
export async function cardForCoach(db: D1Database, card: string, today: string): Promise<{ marker: string; part: ChatPart }> {
  const [name = '', ...args] = card.trim().split(/\s+/);
  const marker: Marker = { what: 'block', name, args };
  return { marker: markerText(marker), part: await blockPart(db, marker, today) };
}

/** Cards that had no data when the coach answered; null when none of them can be built yet. */
export async function rebuildMissing(db: D1Database, view: ChatPart[], today: string): Promise<ChatPart[] | null> {
  let changed = false;
  const rebuilt = await Promise.all(
    view.map(async (part) => {
      if (part.kind !== 'missing' || !part.marker) return part;
      const [segment] = splitMarkers(part.marker);
      if (segment?.kind !== 'marker') return part;
      const again = await blockPart(db, segment.marker, today);
      if (again.kind === 'block') changed = true;
      return again.kind === 'block' ? again : part;
    }),
  );
  return changed ? rebuilt : null;
}

/** A reply as the chat shows it. A block that fails becomes a short notice; the rest still shows. */
export async function buildParts(db: D1Database, reply: string, today: string): Promise<ChatPart[]> {
  const parts = await Promise.all(splitMarkers(reply).map((s) => (s.kind === 'text' ? { kind: 'text' as const, text: s.text } : partFor(db, s.marker, today))));
  return parts.filter((p): p is ChatPart => p !== null);
}
