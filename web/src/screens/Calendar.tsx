import { useMemo, useState } from 'react';
import { useSearchParams } from 'react-router';
import { addDays, mondayOf, type CalendarDay } from '@panel/core';
import { useRunChat } from '../lib/runChat';
import { api, ApiError, useApi } from '../lib/api';
import { longDate, monthName, weekdayShort } from '../lib/format';
import { Icon } from '../ui/Icon';
import { Empty, Pending, Screen } from '../ui/Screen';
import { SessionCard } from '../ui/SessionCard';
import { Sheet } from '../ui/Sheet';
import { useToast } from '../ui/Toast';

const today = () => new Date(Date.now() - 3 * 3_600_000).toISOString().slice(0, 10);

/** The same status the dots show, in words, for screen readers (never color alone). */
function statusWords(day: CalendarDay | undefined): string {
  if (!day) return '';
  const ran = day.done.runs.length > 0;
  const words: string[] = [];
  if (day.run) words.push(ran ? 'corrida hecha' : day.date < today() ? 'corrida salteada' : 'corrida planificada');
  else if (ran) words.push('corrida extra');
  if (day.gym || day.done.gym) words.push(day.done.gym ? 'gimnasio hecho' : 'gimnasio planificado');
  return words.map((w) => `, ${w}`).join('');
}

function Dot({ day }: { day: CalendarDay }) {
  const ran = day.done.runs.length > 0;
  const color = day.run ? (ran ? '#30d158' : day.date < today() ? '#ff453a' : '#0a84ff') : ran ? '#64d2ff' : null;
  return (
    <span style={{ display: 'flex', gap: 3, justifyContent: 'center', minHeight: 6 }} aria-hidden="true">
      {color && <i style={{ width: 6, height: 6, borderRadius: 3, background: color }} />}
      {(day.gym || day.done.gym) && <i style={{ width: 6, height: 6, borderRadius: 3, background: day.done.gym ? '#bf5af2' : 'rgba(191,90,242,.4)' }} />}
    </span>
  );
}

export function Calendar() {
  // The selected day lives in the address, so coming back from a chat keeps it.
  const openRunChat = useRunChat();
  const [params, setParams] = useSearchParams();
  const selected = /^\d{4}-\d{2}-\d{2}$/.test(params.get('dia') ?? '') ? params.get('dia')! : today();
  const setSelected = (date: string) => setParams(date === today() ? {} : { dia: date }, { replace: true });
  const [monday, setMonday] = useState(() => mondayOf(selected));
  const [moving, setMoving] = useState(false);
  const toast = useToast();
  const from = addDays(monday, -7);
  const to = addDays(monday, 27);
  const { data, error, reload } = useApi<CalendarDay[]>(`/calendar?from=${from}&to=${to}`);
  const byDate = useMemo(() => new Map((data ?? []).map((d) => [d.date, d])), [data]);
  const weeks = [0, 1, 2, 3].map((w) => Array.from({ length: 7 }, (_, i) => addDays(monday, w * 7 + i)));
  const day = byDate.get(selected);
  const mid = new Date(`${addDays(monday, 14)}T12:00:00Z`);

  async function move(target: string) {
    if (!day?.run) return;
    const original = day.run.date;
    try {
      await api(`/plan/sessions/${day.run.id}/date`, { method: 'PUT', body: JSON.stringify({ date: target }) });
      setMoving(false);
      setSelected(target);
      reload();
      toast(`Movida al ${longDate(target).toLowerCase()}.`, async () => {
        await api(`/plan/sessions/${day.run!.id}/date`, { method: 'PUT', body: JSON.stringify({ date: original }) }).catch(() => undefined);
        reload();
      });
    } catch (e) {
      const reason = e instanceof ApiError && typeof (e.body as { reason?: string })?.reason === 'string' ? (e.body as { reason: string }).reason : 'No se pudo mover.';
      toast(reason);
    }
  }

  const nav = (
    <div className="row" style={{ gap: 6 }}>
      <button type="button" className="chip icon" aria-label="Semanas anteriores" onClick={() => setMonday(addDays(monday, -28))}><Icon name="chev" small style={{ transform: 'rotate(180deg)' }} /></button>
      <button type="button" className="chip icon" aria-label="Semanas siguientes" onClick={() => setMonday(addDays(monday, 28))}><Icon name="chev" small /></button>
    </div>
  );

  return (
    <Screen title="Calendario" kicker={`${monthName(mid.getUTCMonth())} ${mid.getUTCFullYear()}`} action={nav}>
      <div className="card cal" role="grid" aria-label="Cuatro semanas">
        <div className="calrow head">{['L', 'M', 'M', 'J', 'V', 'S', 'D'].map((d, i) => <span key={i}>{d}</span>)}</div>
        {weeks.map((week) => (
          <div className="calrow" key={week[0]}>
            {week.map((date) => {
              const d = byDate.get(date);
              const cls = ['calday', date === selected ? 'sel' : '', date === today() ? 'now' : ''].filter(Boolean).join(' ');
              return (
                <button type="button" key={date} className={cls} onClick={() => setSelected(date)} aria-label={`${longDate(date)}${statusWords(d)}`} aria-pressed={date === selected}>
                  <b>{Number(date.slice(8))}</b>
                  {d && <Dot day={d} />}
                </button>
              );
            })}
          </div>
        ))}
      </div>
      <div className="leg" style={{ margin: '0 4px 14px' }}>
        <span><i style={{ background: '#0a84ff' }} />Planificada</span>
        <span><i style={{ background: '#30d158' }} />Hecha</span>
        <span><i style={{ background: '#ff453a' }} />Salteada</span>
        <span><i style={{ background: '#bf5af2' }} />Gimnasio</span>
      </div>

      <div className="grphead"><span>{longDate(selected)}</span></div>
      {!data && <Pending error={error} onRetry={reload} />}
      {day?.run && (
        <>
          <SessionCard session={day.run} kicker="Running" />
          {day.run.status === 'planned' && (
            <div className="btns" style={{ margin: '0 0 16px' }}><button type="button" className="btn" onClick={() => setMoving(true)}><Icon name="cal" />Mover a otro día</button></div>
          )}
        </>
      )}
      {day && day.done.runs.filter((r) => r.id !== day.run?.activityId).map((r) => (
        <div className="card" key={r.id} role="group" aria-label={`Corrida extra: ${r.name}`}>
          <div className="kicker"><Icon name="run" small />Corrida extra</div><div className="h2">{r.name}</div>
          <div className="btns"><button type="button" className="btn" onClick={() => void openRunChat(r.id)}><Icon name="chat" small />Charlar sobre esto</button></div>
        </div>
      ))}
      {day?.gym && <div className="card"><div className="kicker"><Icon name="gym" small />Gimnasio · {day.gym}{day.done.gym && <span className="tag t-green" style={{ marginLeft: 'auto' }}>Hecho</span>}</div></div>}
      {data && (!day || (!day.run && !day.gym && day.done.runs.length === 0)) && <Empty>Día libre.</Empty>}

      <Sheet open={moving} title="Mover a otro día" onClose={() => setMoving(false)}>
        <div className="mut" style={{ marginBottom: 12 }}>Elegí un día de esta semana. Si no se puede, te digo por qué.</div>
        <div className="calrow">
          {Array.from({ length: 7 }, (_, i) => addDays(mondayOf(selected), i)).map((date) => (
            <button type="button" key={date} className="calday" disabled={date === selected} onClick={() => move(date)} aria-label={`Mover al ${longDate(date)}`}>
              <small>{weekdayShort(date)}</small><b>{Number(date.slice(8))}</b>
            </button>
          ))}
        </div>
      </Sheet>
    </Screen>
  );
}
