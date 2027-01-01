// The month grid: a coloured label per activity, run or gym, and a short legend below.
import { useRef, useState } from 'react';
import { addDays, KIND_LABEL, mondayOf, type CalendarDay, type SessionKind } from '@panel/core';
import { longDate } from '../lib/format';
import { AlertIcon, alertWords } from '../ui/Weather';

type State = 'done' | 'todo' | 'missed';

/** The first Monday to the last Sunday around the month that holds `date`. */
export function monthGrid(date: string): { first: string; last: string; weeks: string[][] } {
  const start = `${date.slice(0, 8)}01`;
  const next = new Date(Date.UTC(Number(date.slice(0, 4)), Number(date.slice(5, 7)), 1)).toISOString().slice(0, 10);
  const first = mondayOf(start);
  const last = addDays(mondayOf(addDays(next, -1)), 6);
  const weeks: string[][] = [];
  for (let monday = first; monday <= last; monday = addDays(monday, 7)) weeks.push(Array.from({ length: 7 }, (_, i) => addDays(monday, i)));
  return { first, last, weeks };
}

/** The month next to `date`'s, as its first day. */
export function shiftMonth(date: string, by: number): string {
  return new Date(Date.UTC(Number(date.slice(0, 4)), Number(date.slice(5, 7)) - 1 + by, 1)).toISOString().slice(0, 10);
}

const runState = (day: CalendarDay, today: string): State =>
  day.run!.status === 'done' || day.done.runs.some((r) => r.id === day.run!.activityId) ? 'done' : day.run!.status === 'missed' || day.date < today ? 'missed' : 'todo';

const gymState = (day: CalendarDay, today: string): State | null =>
  day.done.gym ? 'done' : !day.gym ? null : day.date < today ? 'missed' : 'todo';

const dayKm = (day: CalendarDay | undefined) => (day?.done.runs ?? []).reduce((sum, r) => sum + (r.distanceKm ?? 0), 0);

type Activity = { id: string; kind: SessionKind | 'extra' | 'gym'; state: State; name: string; km: number | null };

/** Everything the day holds, one by one: the planned run, the runs outside the plan and the gym. */
function activitiesOf(day: CalendarDay, today: string): Activity[] {
  const { run, done } = day;
  const own = done.runs.find((r) => r.id === run?.activityId);
  const gym = gymState(day, today);
  return [
    ...(run ? [{ id: run.id, kind: run.kind, state: runState(day, today), name: KIND_LABEL[run.kind], km: own?.distanceKm ?? run.km ?? null }] : []),
    ...done.runs.filter((r) => r !== own).map((r) => ({ id: r.id, kind: 'extra' as const, state: 'done' as const, name: 'Extra', km: r.distanceKm })),
    ...(gym ? [{ id: 'gym', kind: 'gym' as const, state: gym, name: day.gym ?? 'Gym', km: null }] : []),
  ];
}

const WORDS: Record<State, { he: string; she: string }> = {
  done: { he: 'hecho', she: 'hecha' }, missed: { he: 'salteado', she: 'salteada' }, todo: { he: 'planificado', she: 'planificada' },
};

function inWords({ kind, state }: Activity): string {
  if (kind === 'extra') return 'corrida extra';
  if (kind === 'gym' || kind === 'test') return `${kind === 'gym' ? 'gimnasio' : 'test'} ${WORDS[state].he}`;
  return `corrida ${WORDS[state].she}`;
}

/** What the labels show, in words, for screen readers (never color alone). */
export function statusWords(day: CalendarDay | undefined, today: string): string {
  return day ? activitiesOf(day, today).map((a) => `, ${inWords(a)}`).join('') : '';
}

function Label({ kind, state, name, km }: Activity) {
  const shown = km && Math.round(km);
  return <span className={`callabel ${kind} ${state}`}><span>{name}</span>{shown ? <span>{shown} km</span> : null}</span>;
}

type Props = { month: string; byDate: Map<string, CalendarDay>; selected: string; today: string; onSelect: (date: string) => void; onSwipe: (by: number) => void; label: string };

const SWIPE_PX = 50;

/** The path of a month's grid: only what its marks need. */
export const monthPath = (month: string) => {
  const { first, last } = monthGrid(month);
  return `/calendar?from=${first}&to=${last}`;
};

/** The month follows the finger and, past the threshold, the next one slides in from that side. */
export function MonthGrid({ month, byDate, selected, today, onSelect, onSwipe, label }: Props) {
  const { weeks } = monthGrid(month);
  const startX = useRef<number | null>(null);
  const [dx, setDx] = useState(0);
  const [entering, setEntering] = useState<'next' | 'prev' | null>(null);
  const finish = (x: number) => {
    const moved = startX.current === null ? 0 : x - startX.current;
    startX.current = null;
    setDx(0);
    if (Math.abs(moved) <= SWIPE_PX) return;
    setEntering(moved < 0 ? 'next' : 'prev');
    onSwipe(moved < 0 ? 1 : -1);
  };
  return (
    <div className="cal" role="grid" aria-label={`Mes de ${label}`}
      onPointerDown={(e) => { startX.current = e.clientX; }}
      onPointerMove={(e) => { if (startX.current !== null) setDx(e.clientX - startX.current); }}
      onPointerUp={(e) => finish(e.clientX)}
      onPointerCancel={() => { startX.current = null; setDx(0); }}>
      <div key={month} className={entering ? `calmonth in-${entering}` : 'calmonth'} onAnimationEnd={() => setEntering(null)}
        style={dx ? { transform: `translateX(${dx}px)`, transition: 'none' } : undefined}>
      <div className="calrow head">{['L', 'M', 'M', 'J', 'V', 'S', 'D'].map((d, i) => <span key={i}>{d}</span>)}</div>
      {weeks.map((week) => (
        <div className="calrow" key={week[0]}>
          {week.map((date) => {
            const d = byDate.get(date);
            const outside = date.slice(0, 7) !== month.slice(0, 7);
            const cls = ['calday', date === selected ? 'sel' : '', date === today ? 'now' : '', outside ? 'out' : ''].filter(Boolean).join(' ');
            return (
              <button type="button" key={date} className={cls} onClick={() => onSelect(date)} aria-label={`${longDate(date)}${statusWords(d, today)}${alertWords(d?.alerts ?? [])}`} aria-pressed={date === selected} aria-current={date === today ? 'date' : undefined}>
                <span className="calnum"><b>{Number(date.slice(8))}</b>{d?.alerts.slice(0, 2).map((a) => <AlertIcon key={a} alert={a} />)}</span>
                {d && <span className="callabels" aria-hidden="true">{activitiesOf(d, today).map((a) => <Label key={a.id} {...a} />)}</span>}
              </button>
            );
          })}
        </div>
      ))}
      </div>
    </div>
  );
}

/** While a month has no data yet: its shape, never an empty month. */
export function MonthSkeleton() {
  return <div className="card skel" role="status" aria-label="Cargando el mes" style={{ height: 600, marginTop: 14 }} />;
}

const KINDS = [...(['easy', 'long', 'quality', 'test'] as const).map((kind) => [kind, KIND_LABEL[kind]] as const), ['gym', 'Gimnasio'] as const];
const STATES = [['done', 'Hecho'], ['todo', 'Por hacer'], ['missed', 'Salteado']] as const;

export function MonthLegend() {
  return (
    <ul className="calleg" aria-label="Referencias del calendario">
      {KINDS.map(([kind, name]) => <li key={kind}><span className={`callabel ${kind} done`} />{name}</li>)}
      {STATES.map(([state, name]) => <li key={state}><span className={`callabel ${state}`} />{name}</li>)}
    </ul>
  );
}

/** Km run, planned runs done out of those due until today (and how many are left), and gym days done, in the month. */
export function monthSummary(days: CalendarDay[], today: string) {
  const planned = days.filter((d) => d.run);
  const due = planned.filter((d) => d.date <= today);
  const gymDays = days.filter((d) => d.gym || d.done.gym);
  return {
    km: days.reduce((sum, d) => sum + dayKm(d), 0),
    runsDone: due.filter((d) => runState(d, today) === 'done').length,
    runsDue: due.length,
    runsLeft: planned.length - due.length,
    gymDone: gymDays.filter((d) => d.done.gym).length,
    gymPlanned: gymDays.length,
  };
}
