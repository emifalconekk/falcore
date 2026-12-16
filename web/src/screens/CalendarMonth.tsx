// The month grid: one square per session, colored by kind, that reads without a legend.
import { useRef } from 'react';
import { addDays, mondayOf, type CalendarDay, type SessionKind } from '@panel/core';
import { longDate, num } from '../lib/format';
import { AlertIcon, alertWords } from '../ui/Weather';

export const KIND_COLOR: Record<SessionKind | 'gym' | 'extra', string> = {
  easy: '#30d158', quality: '#ff9f0a', test: '#ff9f0a', long: '#0a84ff', gym: '#bf5af2', extra: '#64d2ff',
};
const KIND_LETTER: Record<SessionKind | 'gym', string> = { easy: 'S', quality: 'C', test: 'T', long: 'L', gym: 'G' };

type State = 'done' | 'todo' | 'missed';
type Square = { color: string; letter: string; state: State };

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

function squares(day: CalendarDay, today: string): Square[] {
  const list: Square[] = [];
  if (day.run) list.push({ color: KIND_COLOR[day.run.kind], letter: KIND_LETTER[day.run.kind], state: runState(day, today) });
  for (const _ of day.done.runs.filter((r) => r.id !== day.run?.activityId)) list.push({ color: KIND_COLOR.extra, letter: '', state: 'done' });
  if (day.gym || day.done.gym) list.push({ color: KIND_COLOR.gym, letter: KIND_LETTER.gym, state: day.done.gym ? 'done' : day.date < today ? 'missed' : 'todo' });
  return list;
}

/** The same status the squares show, in words, for screen readers (never color alone). */
export function statusWords(day: CalendarDay | undefined, today: string): string {
  if (!day) return '';
  const words: string[] = [];
  if (day.run) words.push({ done: 'corrida hecha', missed: 'corrida salteada', todo: 'corrida planificada' }[runState(day, today)]);
  else if (day.done.runs.length) words.push('corrida extra');
  if (day.gym || day.done.gym) words.push(day.done.gym ? 'gimnasio hecho' : day.date < today ? 'gimnasio salteado' : 'gimnasio planificado');
  return words.map((w) => `, ${w}`).join('');
}

export const dayKm = (day: CalendarDay | undefined) => (day?.done.runs ?? []).reduce((sum, r) => sum + (r.distanceKm ?? 0), 0);

function SquareMark({ s }: { s: Square }) {
  const style = s.state === 'done'
    ? { background: s.color, color: '#000' }
    : s.state === 'missed' ? { border: '1.5px dashed #ff453a', color: '#ff453a' } : { border: `1.5px solid ${s.color}`, color: s.color };
  return <i className="calsq" style={style}>{s.state === 'done' ? '✓' : s.state === 'missed' ? '✕' : s.letter}</i>;
}

type Props = { month: string; byDate: Map<string, CalendarDay>; selected: string; today: string; onSelect: (date: string) => void; onSwipe: (by: number) => void; label: string };

const SWIPE_PX = 50;

export function MonthGrid({ month, byDate, selected, today, onSelect, onSwipe, label }: Props) {
  const { weeks } = monthGrid(month);
  const startX = useRef<number | null>(null);
  return (
    <div className="card cal" role="grid" aria-label={`Mes de ${label}`} style={{ touchAction: 'pan-y' }}
      onPointerDown={(e) => { startX.current = e.clientX; }}
      onPointerUp={(e) => {
        const dx = startX.current === null ? 0 : e.clientX - startX.current;
        startX.current = null;
        if (Math.abs(dx) > SWIPE_PX) onSwipe(dx < 0 ? 1 : -1);
      }}>
      <div className="calrow head">{['L', 'M', 'M', 'J', 'V', 'S', 'D'].map((d, i) => <span key={i}>{d}</span>)}</div>
      {weeks.map((week) => (
        <div className="calrow" key={week[0]}>
          {week.map((date) => {
            const d = byDate.get(date);
            const outside = date.slice(0, 7) !== month.slice(0, 7);
            const km = dayKm(d);
            const cls = ['calday', date === selected ? 'sel' : '', date === today ? 'now' : '', outside ? 'out' : ''].filter(Boolean).join(' ');
            return (
              <button type="button" key={date} className={cls} onClick={() => onSelect(date)} aria-label={`${longDate(date)}${statusWords(d, today)}${alertWords(d?.alerts ?? [])}`} aria-pressed={date === selected}>
                {d?.alerts.length ? <span className="calwx">{d.alerts.map((a) => <AlertIcon key={a} alert={a} />)}</span> : null}
                <b>{Number(date.slice(8))}</b>
                <span className="calsqs" aria-hidden="true">{d && squares(d, today).map((s, i) => <SquareMark key={i} s={s} />)}</span>
                {km > 0 && <small className="num" aria-hidden="true">{num(km, km % 1 ? 1 : 0)}</small>}
              </button>
            );
          })}
        </div>
      ))}
    </div>
  );
}

/** Km run, planned runs done and gym days done, in the month. */
export function monthSummary(days: CalendarDay[], today: string) {
  const planned = days.filter((d) => d.run);
  const gymDays = days.filter((d) => d.gym || d.done.gym);
  return {
    km: days.reduce((sum, d) => sum + dayKm(d), 0),
    runsDone: planned.filter((d) => runState(d, today) === 'done').length,
    runsPlanned: planned.length,
    gymDone: gymDays.filter((d) => d.done.gym).length,
    gymPlanned: gymDays.length,
  };
}
