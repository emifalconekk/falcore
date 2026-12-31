// A running plan as data (weeks of sessions), and how each session is rendered for the street
// (min/km, trot warm-up, no walking) or the treadmill (walk warm-up and cool-down, intervals by HR).
// The real plan lives in the database, never in this public repo.
import { kmhFromPace } from './training';

export type Range = readonly [number, number];
export type RunStep =
  | { kind: 'run' | 'recover'; minutes?: number; km?: number; hr?: Range; pace?: readonly [string, string]; note?: string }
  | { kind: 'repeat'; times: number; steps: RunStep[] };
export type SessionKind = 'quality' | 'long' | 'easy' | 'test';
export type Surface = 'street' | 'treadmill';
export type Weekday = 'mon' | 'tue' | 'wed' | 'thu' | 'fri' | 'sat' | 'sun';
export type WeekPlan = { monday: string; sessions: { day: Weekday; kind: SessionKind; title: string; main: RunStep[] }[] };
export type PlannedSession = { date: string; kind: SessionKind; title: string; main: RunStep[] };

const DAY_OFFSET: Record<Weekday, number> = { mon: 0, tue: 1, wed: 2, thu: 3, fri: 4, sat: 5, sun: 6 };

export function addDays(date: string, days: number): string {
  const d = new Date(`${date}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

export function sessionsFromWeeks(weeks: WeekPlan[]): PlannedSession[] {
  return weeks.flatMap((week) =>
    week.sessions.map((s) => ({ date: addDays(week.monday, DAY_OFFSET[s.day]), kind: s.kind, title: s.title, main: s.main })),
  );
}

function secondsOf(pace: string): number {
  const [min, sec] = pace.split(':').map(Number) as [number, number];
  return min * 60 + sec;
}

function kmh(secPerKm: number): string {
  return kmhFromPace(secPerKm).toFixed(1).replace('.', ',');
}

function withNote(text: string, note?: string): string {
  return note ? `${text}, ${note}` : text;
}

/** A treadmill is set in km/h, so a pace range becomes its speed range, slow to fast. */
function speedNote(pace: readonly [string, string], note?: string): string {
  return withNote(`${kmh(secondsOf(pace[1]))}–${kmh(secondsOf(pace[0]))} km/h`, note);
}

const tenth = (value: number) => Math.round(value * 10) / 10;

/** The speed the plan asked for in the work reps, in km/h slow to fast; null when no step has a pace. */
export function workSpeed(steps: RunStep[]): readonly [number, number] | null {
  for (const step of steps) {
    const found = step.kind === 'repeat' ? workSpeed(step.steps) : step.kind === 'run' && step.pace
      ? [tenth(kmhFromPace(secondsOf(step.pace[1]))), tenth(kmhFromPace(secondsOf(step.pace[0])))] as const
      : null;
    if (found) return found;
  }
  return null;
}

/** Easy pace range in s/km (`fast` is the lower number), from the current VDOT. */
export type EasyPace = { fast: number; slow: number };

function isEasy(hr: Range, easyHr: Range): boolean {
  return hr[0] >= easyHr[0] && hr[1] <= easyHr[1];
}

const isEasyRun = (step: RunStep | undefined, easyHr: Range): boolean => step?.kind === 'run' && step.hr !== undefined && step.hr[1] <= easyHr[1];

/** An easy step right after reps that already end recovering: the same easy block twice. */
export function repeatsCooldown(main: RunStep[], easyHr: Range): boolean {
  const [before, last] = main.slice(-2);
  return before?.kind === 'repeat' && before.steps.at(-1)?.kind === 'recover' && isEasyRun(last, easyHr);
}

export type WarmupRules = { streetTrotMinutes: number; easyHr: Range; treadmillWalk: string };

/**
 * Full step list for a surface: warm-up rules from the coach; on the treadmill the watch goes by HR and the note gives
 * the speed, from the step's pace or, for an easy step, from the easy pace.
 */
export function stepsFor(session: PlannedSession, surface: Surface, rules: WarmupRules, easyPace?: EasyPace): RunStep[] {
  const needsWarmup = session.kind === 'quality' || session.kind === 'test';
  if (surface === 'street') {
    const trot = { kind: 'run', minutes: rules.streetTrotMinutes, hr: rules.easyHr, note: 'trote suave de calentamiento' } satisfies RunStep;
    if (!needsWarmup) return session.main;
    const [first, ...rest] = session.main;
    // A session that already starts easy brings its own warm-up: a second one would repeat it.
    if (first?.kind === 'run' && isEasyRun(first, rules.easyHr)) return [{ ...first, note: trot.note }, ...rest];
    return [trot, ...session.main];
  }
  const walk: RunStep = { kind: 'recover', minutes: 5, note: rules.treadmillWalk };
  const byHr = (steps: RunStep[]): RunStep[] =>
    steps.map((s) => {
      if (s.kind === 'repeat') return { ...s, steps: byHr(s.steps) };
      if (s.pace) return { ...s, pace: undefined, note: speedNote(s.pace, s.note) };
      if (s.kind === 'run' && s.hr && easyPace && isEasy(s.hr, rules.easyHr)) {
        return { ...s, note: withNote(`${kmh(easyPace.slow)}–${kmh(easyPace.fast)} km/h, ajustá por FC`, s.note) };
      }
      return s;
    });
  return [walk, ...byHr(session.main), walk];
}

const WEEKDAY_NAMES = ['Domingo', 'Lunes', 'Martes', 'Miercoles', 'Jueves', 'Viernes', 'Sabado'];

export function weekdayOf(date: string): number {
  return new Date(`${date}T12:00:00Z`).getUTCDay();
}

/** Watch workout name: "Lugar Sesión - Día". */
export function watchName(session: PlannedSession, surface: Surface): string {
  const place = surface === 'street' ? 'Calle' : 'Cinta';
  return `${place} ${session.title} - ${WEEKDAY_NAMES[weekdayOf(session.date)]}`;
}

/** Monday of the week that contains the date. */
export function mondayOf(date: string): string {
  return addDays(date, -((weekdayOf(date) + 6) % 7));
}
