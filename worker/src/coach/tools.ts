// What the coach can look up or keep. Numbers come from code; the coach only explains them.
import type Anthropic from '@anthropic-ai/sdk';
import { EXTRA_KINDS, FEEL_NAMES, forecastByDay, type HourForecast } from '@panel/core';
import { isDate } from '../dates';
import { readProfile, readSetting } from '../db/profile';
import { exerciseName, gymForCoach, gymNames } from '../db/gym';
import { activitiesBetween, allGoals, daysBetween, gymBetween, planBetween } from '../db/queries';
import type { ActivityRow, DayRow, GymRow, PlanRow } from '../db/rows';
import { raceDays, runVdots, watchOf } from '../views/shared';

type Tool = Anthropic.Beta.Messages.BetaTool;

const RANGE = {
  type: 'object',
  properties: { from: { type: 'string', description: 'YYYY-MM-DD' }, to: { type: 'string', description: 'YYYY-MM-DD' } },
  required: ['from', 'to'],
  additionalProperties: false,
} as const;

export const TOOLS: Tool[] = [
  { name: 'get_days', description: 'Sleep, HRV, resting HR, Body Battery, calories and steps per day (max 62 days). A field that is missing has no reading. Ask for a single day to also get the times of each sleep stage.', input_schema: RANGE },
  { name: 'get_activities', description: 'Runs, walks and strength sessions with distance, time, HR and load (max 62 days); vdot is what a hard street run proves by its times, and easy runs have none. feel (Muy mala, Mala, Normal, Buena, Muy buena) and rpe (effort, 1 to 10) are what the athlete logged on the watch after the run. A field that is missing has no reading.', input_schema: RANGE },
  { name: 'get_plan', description: 'Planned runs with their status (planned, done, missed), their steps and what was sent to the watch (on_watch; current false means it changed or moved since), and the gym sessions done (max 62 days).', input_schema: RANGE },
  {
    name: 'get_forecast',
    description:
      'Hourly forecast for Montevideo already stored by the daily sync (today and the next 6 days): temperature, dew point, feels-like, rain probability, wind, storm, and the best hour to run per day. Today only has the hours still ahead.',
    input_schema: {
      type: 'object',
      properties: { date: { type: 'string', description: 'YYYY-MM-DD; omit for every stored day' } },
      additionalProperties: false,
    },
  },
  { name: 'get_gym', description: 'Gym sessions from openGym: each exercise (id and name) with its sets as "kg×reps", and record when it was a personal record that day (max 62 days).', input_schema: RANGE },
  {
    name: 'propose_gym_note',
    description:
      'Only when the athlete asks what to change in the gym: offers a card that, if they tap it, leaves a one-line proposal in that exercise\'s note in openGym (shown under its name while training). They change the weight themselves.',
    input_schema: {
      type: 'object',
      properties: { exercise: { type: 'string', description: 'exercise id from get_gym' }, text: { type: 'string', maxLength: 140 } },
      required: ['exercise', 'text'],
      additionalProperties: false,
    },
  },
  {
    name: 'propose_workout',
    description:
      'Shows a card with a run you put together for a day without a planned run. Tapping it adds it to the calendar as an extra and sends it to the watch. You write only the main part; the panel adds the rest: the easy trot before quality on the street, the walks at both ends on the treadmill, and the place and day in the name. Quality: start with the first hard block; reps go in a repeat, each with its recovery, and the last recovery closes the session. Easy: one continuous step at easy HR. Long: one easy step, with a firmer finish if it fits. Each step has a different target from the one before. Steps: {"kind":"run","minutes":15,"hr":[155,165],"note":"firme"}; km instead of minutes and "pace":["4:25","4:35"] also work; {"kind":"recover","minutes":2}; {"kind":"repeat","times":5,"steps":[...]}. Use hr for anything over 5 minutes, pace for shorter reps.',
    input_schema: {
      type: 'object',
      properties: {
        date: { type: 'string', description: 'YYYY-MM-DD' },
        kind: { type: 'string', enum: [...EXTRA_KINDS] },
        title: { type: 'string', description: "only the session, e.g. Tempo 2×9'" },
        surface: { type: 'string', enum: ['street', 'treadmill'] },
        steps: { type: 'array', items: { type: 'object' } },
      },
      required: ['date', 'kind', 'title', 'surface', 'steps'],
      additionalProperties: false,
    },
  },
  {
    name: 'show_card',
    description:
      'Shows a panel card in your reply and gives you its data first, so your text matches what the athlete sees. CARD is a block marker without brackets, e.g. "series 123", "trend km month", "week 2030-03-04". Then write its [[block ...]] marker where the card goes.',
    input_schema: {
      type: 'object',
      properties: { card: { type: 'string', description: 'NAME ARGS, as in the block markers' } },
      required: ['card'],
      additionalProperties: false,
    },
  },
  {
    name: 'set_treadmill_speed',
    description:
      'Only when the athlete says in their note the speed of the work reps of a treadmill run: keep it, in km/h, so the cards use it instead of the watch\'s speed (wrong on a treadmill). Call it before show_card.',
    input_schema: {
      type: 'object',
      properties: { activity: { type: 'string', description: 'activity id' }, kmh: { type: 'number', minimum: 4, maximum: 25 } },
      required: ['activity', 'kmh'],
      additionalProperties: false,
    },
  },
  {
    name: 'remember',
    description: 'Keep a short durable fact about the athlete (an injury, a preference, a schedule constraint). Not for one-off details.',
    input_schema: {
      type: 'object',
      properties: { category: { type: 'string', enum: ['health', 'preference', 'schedule', 'general'] }, text: { type: 'string', maxLength: 500 } },
      required: ['category', 'text'],
      additionalProperties: false,
    },
  },
];

const MAX_DAYS = 62;

/** Every token of a lookup is paid again with the chat: only what has a value, with one decimal at most. */
function lean(row: Record<string, unknown>): Record<string, unknown> {
  return Object.fromEntries(
    Object.entries(row).filter(([, value]) => value !== null && value !== undefined).map(([key, value]) => [key, typeof value === 'number' ? Math.round(value * 10) / 10 : value]),
  );
}

const dayForCoach = ({ sleep_levels: _levels, synced_at: _synced, ...day }: DayRow) => lean(day);

/** The stages piece by piece are the heaviest part of a day: they only go when one night is asked alone. */
const nightForCoach = (day: DayRow) => ({ ...dayForCoach(day), ...(day.sleep_levels && { sleep_levels: JSON.parse(day.sleep_levels) as unknown }) });

/** A run's laps and 5-second samples would fill the context; the series and hr cards give the coach what they say. */
function activityForCoach(run: ActivityRow, vdots: Map<string, number>) {
  // The column of the old estimate by heart rate is still in the table.
  const { laps: _laps, hr_samples: _samples, analyzed_at: _analyzed, feel_read: _read, effective_vdot: _old, ...activity } = run as ActivityRow & { effective_vdot?: number };
  return lean({ ...activity, feel: run.feel && FEEL_NAMES[run.feel - 1], vdot: vdots.get(run.id) ?? null });
}

function planForCoach(row: PlanRow) {
  const { detail, watch_sent: _sent, watch_workout_id: _workout, ...session } = row;
  return lean({ ...session, steps: JSON.parse(detail) as unknown, on_watch: watchOf(row) });
}

const gymDayForCoach = ({ date, name, sets, duration_s }: GymRow) => lean({ date, name, sets, duration_s });

function validRange(input: { from?: unknown; to?: unknown }): input is { from: string; to: string } {
  if (!isDate(input.from) || !isDate(input.to) || input.from > input.to) return false;
  return (Date.parse(input.to) - Date.parse(input.from)) / 86_400_000 <= MAX_DAYS;
}

/** `now` is the local 'YYYY-MM-DDTHH:MM'; with it, today's forecast keeps only the hours still ahead. */
export async function runTool(db: D1Database, name: string, input: Record<string, unknown>, now?: string): Promise<{ content: string; isError: boolean }> {
  const ok = (value: unknown) => ({ content: JSON.stringify(value), isError: false });
  if (name === 'remember') {
    const { category, text } = input;
    if (typeof category !== 'string' || typeof text !== 'string' || !text.trim() || text.length > 500) return { content: 'invalid input', isError: true };
    const now = new Date().toISOString();
    await db.prepare("INSERT INTO memory (category, text, source, created_at, updated_at) VALUES (?, ?, 'ai', ?, ?)").bind(category, text.trim(), now, now).run();
    return ok({ saved: true });
  }
  if (name === 'set_treadmill_speed') {
    const { activity, kmh } = input;
    if (typeof activity !== 'string' || typeof kmh !== 'number' || kmh < 4 || kmh > 25) return { content: 'invalid input', isError: true };
    const saved = await db.prepare("UPDATE activities SET treadmill_kmh = ? WHERE id = ? AND surface = 'treadmill'").bind(kmh, activity).run();
    return saved.meta.changes ? ok({ saved: kmh }) : { content: 'not a treadmill run', isError: true };
  }
  if (name === 'propose_gym_note') {
    const { exercise, text } = input;
    const names = await gymNames(db);
    const known = typeof exercise === 'string' && (await db.prepare("SELECT 1 FROM gym_sessions WHERE entries LIKE ?").bind(`%"id":${JSON.stringify(exercise)}%`).first());
    if (!known || typeof text !== 'string' || !text.trim() || text.length > 140 || text.includes('\n')) return { content: 'unknown exercise or invalid text', isError: true };
    return ok({ proposed: true, exercise: exerciseName(names, exercise) });
  }
  if (name === 'get_forecast') {
    const ahead = ((await readSetting<HourForecast[]>(db, 'forecast')) ?? []).filter((h) => !now || h.time.slice(0, 10) !== now.slice(0, 10) || h.time >= now);
    const days = forecastByDay(ahead).filter((d) => input.date === undefined || d.date === input.date);
    return days.length ? ok(days) : { content: 'no forecast stored for that day; it covers today and the next 6 days', isError: false };
  }
  if (!validRange(input)) return { content: `from/to must be dates, from <= to, at most ${MAX_DAYS} days apart`, isError: true };
  if (name === 'get_days') return ok((await daysBetween(db, input.from, input.to)).map(input.from === input.to ? nightForCoach : dayForCoach));
  if (name === 'get_activities') {
    const [runs, profile, goals] = await Promise.all([activitiesBetween(db, input.from, input.to), readProfile(db), allGoals(db)]);
    const vdots = runVdots(runs, profile, raceDays(goals));
    return ok(runs.map((r) => activityForCoach(r, vdots)));
  }
  if (name === 'get_gym') return ok(await gymForCoach(db, input.from, input.to));
  if (name === 'get_plan') return ok({ runs: (await planBetween(db, input.from, input.to)).map(planForCoach), gym: (await gymBetween(db, input.from, input.to)).map(gymDayForCoach) });
  return { content: `unknown tool ${name}`, isError: true };
}
