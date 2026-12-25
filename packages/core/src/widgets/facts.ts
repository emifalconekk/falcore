// What the widgets say about today, in words shared by every drawing.
import type { DayTrend, TodayView } from '../api';
import { clock, km, KIND_LABEL, num, hoursMinutes } from '../format';
import type { SessionKind } from '../plan';
import { nextRace, daysUntil, weekTotals } from '../today-insights';
import { loadZone } from '../today-cards';
import { sleepReading } from '../readings';
import type { Palette } from './styles';

export const NONE = '—';
export const show = <T>(value: T | null | undefined, write: (value: T) => string): string => (value === null || value === undefined ? NONE : write(value));
export const whole = (value: number | null | undefined): string => show(value, (v) => num(Math.round(v)));
export const decimal = (value: number | null | undefined): string => show(value, (v) => num(v, 1));

const KIND_COLORS = { quality: 'orange', test: 'orange', easy: 'green', long: 'blue' } as const satisfies Record<SessionKind, keyof Palette>;
export const kindColor = (kind: SessionKind, c: Palette): string => c[KIND_COLORS[kind]];

export function runFacts(view: TodayView) {
  const next = view.upcoming;
  if (!next) return null;
  const { finished } = next;
  const hour = next.day === 'today' && !finished ? view.bestHour : null;
  const pace = finished?.paceSecPerKm ? ` a ${clock(finished.paceSecPerKm)}` : '';
  return {
    day: next.day === 'today' ? 'HOY' : 'MAÑANA',
    title: finished ? `${km(Math.round(finished.km * 10) / 10)}${pace}` : next.session.title,
    kind: next.session.kind,
    label: finished ? 'Hecha' : KIND_LABEL[next.session.kind],
    done: finished !== undefined,
    when: finished ? show(finished.avgHr, (hr) => `${Math.round(hr)} ppm · ${clock(finished.durationSec)}`)
      : hour ? `${hour.tomorrow ? 'Mañana ' : ''}${hour.time} · ${Math.round(hour.tempC)} °C`
        : next.day === 'today' ? 'Cuando puedas' : 'Mañana',
    steps: next.session.street,
    alerts: next.alerts,
  };
}

export function gymFacts(view: TodayView) {
  return view.gym ? { name: view.gym.name, state: view.gym.done ? 'Hecho' : 'Por hacer', done: view.gym.done } : null;
}

export function weekFacts(view: TodayView) {
  const { km: ran, done, planned } = weekTotals(view.week);
  return { km: km(ran), done, planned, text: `${km(ran)} · ${done} de ${planned}`, share: planned ? done / planned : null };
}

/** The race to count down to, or the first goal when none has a date ahead. */
export function goalFacts(view: TodayView) {
  const race = nextRace(view.goals, view.date);
  const goal = race ?? view.goals[0] ?? null;
  const now = view.widgets.vdot;
  const needed = goal?.vdotNeeded ?? null;
  return {
    label: goal?.label ?? null, date: race?.date ?? null, days: race ? daysUntil(view.date, race.date!) : null, now, needed,
    share: now && needed ? Math.min(1, now / needed) : null,
    gap: now && needed ? (now >= needed ? 'llegaste al nivel' : `te faltan ${num(needed - now, 1)}`) : null,
  };
}

export const lastNight = (view: TodayView): DayTrend | null => view.history.find((d) => d.date === view.date) ?? null;

export const slept = (night: DayTrend | null): string | null => (night?.bedtime && night.wake ? `${night.bedtime} a ${night.wake}` : null);

/** The night's phases, longest-recovering first, as hours. */
export function phases(night: DayTrend | null, c: Palette) {
  const all = [
    { name: 'Profundo', hours: night?.deepHours ?? null, color: c.blue }, { name: 'REM', hours: night?.remHours ?? null, color: c.purple },
    { name: 'Ligero', hours: night?.lightHours ?? null, color: c.cyan }, { name: 'Despierto', hours: night?.awakeHours ?? null, color: c.orange },
  ];
  return all.map((p) => ({ ...p, text: show(p.hours, (h) => (h < 1 ? `${Math.round(h * 60)} min` : hoursMinutes(h))) }));
}

const LOAD_WORDS = { low: 'bajando', steady: 'en zona', high: 'subiendo' } as const;
export const loadWord = (ratio: number | null): string => show(ratio, (r) => LOAD_WORDS[loadZone(r)]);
export const sleepWord = (score: number | null): string => show(score, (s) => sleepReading(s)[0]);

export const average = (values: (number | null)[]): number | null => {
  const known = values.filter((v): v is number => v !== null);
  return known.length ? known.reduce((a, b) => a + b, 0) / known.length : null;
};
