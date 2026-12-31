// A run the coach puts together: the model picks the steps, this checks them before anything is stored or sent.
import type { Range, RunStep, SessionKind, Surface } from './plan';

export const EXTRA_KINDS = ['easy', 'quality', 'long'] as const satisfies readonly SessionKind[];
/** `main` leaves out the warm-up each surface adds, like every plan session. */
export type Workout = { date: string; kind: (typeof EXTRA_KINDS)[number]; title: string; surface: Surface; main: RunStep[] };
export type ParsedWorkout = { ok: true; workout: Workout } | { ok: false; reason: string };

const MAX_MINUTES = 150;
const MIN_PER_KM = 6; // only to bound the length of steps given in km
const MAX_STEPS = 12;
const MAX_TIMES = 20;
const TITLE_MAX = 40;
const NOTE_MAX = 80;
const MIN_HR = 90;
const PACE_LIMITS: Range = [150, 600]; // s/km

/** The watch name adds the place and the day, so the title keeps only the session. */
const sessionTitle = (title: string): string =>
  title.trim().replace(/^(calle|cinta) /i, '').replace(/ - (lunes|martes|mi[eé]rcoles|jueves|viernes|s[aá]bado|domingo)$/i, '');

class Invalid extends Error {}
const demand: (condition: unknown, reason: string) => asserts condition = (condition, reason) => {
  if (!condition) throw new Invalid(reason);
};
const isObject = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value);
const isPositive = (value: unknown): value is number => typeof value === 'number' && value > 0 && Number.isFinite(value);
const isLine = (value: unknown, max: number): value is string => typeof value === 'string' && value.trim() !== '' && value.length <= max && !value.includes('\n');

function isCalendarDate(value: unknown): value is string {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T12:00:00Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().startsWith(value);
}

function heartRate(value: unknown, maxHr: number): Range {
  demand(Array.isArray(value) && value.length === 2 && value.every(Number.isInteger), 'hr must be [low, high] in bpm');
  const [low, high] = value as [number, number];
  demand(low < high && low >= MIN_HR && high <= maxHr, `hr must go low to high, between ${MIN_HR} and ${maxHr}`);
  return [low, high];
}

function paceRange(value: unknown): readonly [string, string] {
  const seconds = (pace: unknown) => {
    const match = typeof pace === 'string' ? /^(\d{1,2}):([0-5]\d)$/.exec(pace) : null;
    return match ? Number(match[1]) * 60 + Number(match[2]) : NaN;
  };
  demand(Array.isArray(value) && value.length === 2 && value.every((p) => seconds(p) >= PACE_LIMITS[0] && seconds(p) <= PACE_LIMITS[1]), 'pace must be ["m:ss", "m:ss"] per km, from 2:30 to 10:00');
  const [a, b] = value as [string, string];
  return seconds(a) <= seconds(b) ? [a, b] : [b, a];
}

function parseStep(value: unknown, maxHr: number, inRepeat = false): RunStep {
  demand(isObject(value), 'each step must be an object');
  if (value.kind === 'repeat') {
    demand(!inRepeat, 'a repeat cannot hold another repeat');
    demand(Number.isInteger(value.times) && (value.times as number) >= 2 && (value.times as number) <= MAX_TIMES, `times must be 2 to ${MAX_TIMES}`);
    return { kind: 'repeat', times: value.times as number, steps: parseSteps(value.steps, maxHr, true) };
  }
  const { kind, minutes, km, hr, pace, note } = value;
  demand(kind === 'run' || kind === 'recover', 'kind must be run, recover or repeat');
  demand((minutes === undefined) !== (km === undefined) && isPositive(minutes ?? km), 'each step needs minutes or km, not both');
  demand(kind === 'recover' || hr !== undefined || pace !== undefined, 'a run step needs hr or pace');
  demand(note === undefined || isLine(note, NOTE_MAX), `note must be one line of up to ${NOTE_MAX} characters`);
  return {
    kind,
    ...(minutes !== undefined ? { minutes: minutes as number } : { km: km as number }),
    ...(hr !== undefined && { hr: heartRate(hr, maxHr) }),
    ...(pace !== undefined && { pace: paceRange(pace) }),
    ...(note !== undefined && { note }),
  };
}

function parseSteps(value: unknown, maxHr: number, inRepeat = false): RunStep[] {
  demand(Array.isArray(value) && value.length > 0 && value.length <= MAX_STEPS, `steps must be a list of 1 to ${MAX_STEPS}`);
  return value.map((step) => parseStep(step, maxHr, inRepeat));
}

const roughMinutes = (steps: RunStep[]): number =>
  steps.reduce((sum, s) => sum + (s.kind === 'repeat' ? s.times * roughMinutes(s.steps) : (s.minutes ?? s.km! * MIN_PER_KM)), 0);

/** The coach's session as plan data, or why it is not one, for the coach to fix. */
export function parseWorkout(input: Record<string, unknown>, maxHr: number): ParsedWorkout {
  const { date, kind, title, surface, steps } = input;
  try {
    demand(isCalendarDate(date), 'date must be YYYY-MM-DD');
    demand((EXTRA_KINDS as readonly unknown[]).includes(kind), `kind must be ${EXTRA_KINDS.join(', ')}`);
    demand(isLine(title, TITLE_MAX), `title must be one line of up to ${TITLE_MAX} characters`);
    demand(surface === 'street' || surface === 'treadmill', 'surface must be street or treadmill');
    const main = parseSteps(steps, maxHr);
    demand(roughMinutes(main) <= MAX_MINUTES, `the session must not go over ${MAX_MINUTES} minutes`);
    return { ok: true, workout: { date, kind: kind as Workout['kind'], title: sessionTitle(title), surface, main } };
  } catch (error) {
    if (error instanceof Invalid) return { ok: false, reason: error.message };
    throw error;
  }
}
