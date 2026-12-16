import { useMemo, useState } from 'react';
import { useSearchParams } from 'react-router';
import { addDays, mondayOf, type CalendarDay, type GymView } from '@panel/core';
import { useRunChat } from '../lib/runChat';
import { api, ApiError, useApi } from '../lib/api';
import { km, longDate, monthName, shortDate, weekdayShort, whole } from '../lib/format';
import { Icon } from '../ui/Icon';
import { Empty, Pending, Screen } from '../ui/Screen';
import { SessionCard } from '../ui/SessionCard';
import { Sheet, useSheetParam } from '../ui/Sheet';
import { useToast } from '../ui/Toast';
import { KIND_COLOR, MonthGrid, monthGrid, monthSummary, shiftMonth } from './CalendarMonth';
import { gymSheet, useGymChat } from './GymProgress';
import { Section } from '../ui/SheetParts';

const today = () => new Date(Date.now() - 3 * 3_600_000).toISOString().slice(0, 10);
const KIND_LABEL = { quality: 'Calidad', long: 'Larga', easy: 'Suave', test: 'Test' } as const;

function DayCard({ label, icon, color, title, tag, onOpen }: { label: string; icon: 'run' | 'gym'; color: string; title: string; tag: string; onOpen: () => void }) {
  return (
    <button type="button" className="card tap" aria-haspopup="dialog" aria-label={label} onClick={onOpen} style={{ display: 'block', width: '100%', textAlign: 'left', borderLeft: `3px solid ${color}` }}>
      <div className="kicker"><Icon name={icon} small />{icon === 'run' ? 'Running' : 'Gimnasio'}<span className="tag" style={{ marginLeft: 'auto' }}>{tag}</span></div>
      <div className="h2">{title}</div>
    </button>
  );
}

/** The routine to do: each exercise with the last weight used (openGym decides the next one) and when it was last done. */
function GymToDo({ name, gym }: { name: string; gym: GymView | null }) {
  const routine = gym?.routines.find((r) => r.name.toLowerCase() === name.toLowerCase());
  if (!routine) return <p className="mut">No encuentro la rutina {name} en openGym.</p>;
  const last = routine.sessions.at(-1);
  return (
    <>
      <div className="mut">{last ? `Última vez: ${shortDate(last.date)}` : 'Todavía no la hiciste.'}</div>
      <Section title="Ejercicios">
        <table className="paces">
          <thead><tr><th>Ejercicio</th><th>Último peso</th></tr></thead>
          <tbody>
            {routine.exercises.map((e) => {
              const top = gym!.exercises.find((x) => x.id === e.id)?.history.at(-1)?.topW;
              return <tr key={e.id}><td>{e.name}</td><td className="num">{top === undefined ? '—' : `${whole(top)} kg`}</td></tr>;
            })}
          </tbody>
        </table>
        <p className="mut3">El peso que toca lo calcula openGym con la regla de la rutina; acá va el último que usaste.</p>
      </Section>
    </>
  );
}

export function Calendar() {
  // The selected day lives in the address, so coming back from a chat keeps it.
  const openRunChat = useRunChat();
  const openGymChat = useGymChat();
  const [params, setParams] = useSearchParams();
  const [detail, openDetail, closeDetail] = useSheetParam();
  const selected = /^\d{4}-\d{2}-\d{2}$/.test(params.get('dia') ?? '') ? params.get('dia')! : today();
  const setSelected = (date: string) => setParams(date === today() ? {} : { dia: date }, { replace: true });
  const [month, setMonth] = useState(() => `${selected.slice(0, 8)}01`);
  const toast = useToast();
  const { first, last } = monthGrid(month);
  const { data, error, reload } = useApi<CalendarDay[]>(`/calendar?from=${first}&to=${last}`);
  const { data: gym } = useApi<GymView>('/gym');
  const byDate = useMemo(() => new Map((data ?? []).map((d) => [d.date, d])), [data]);
  const day = byDate.get(selected);
  const monthLabel = monthName(Number(month.slice(5, 7)) - 1);
  const summary = monthSummary((data ?? []).filter((d) => d.date.slice(0, 7) === month.slice(0, 7)), today());
  const gymDone = day?.done.gym ? gym?.sessions.find((s) => s.date === selected) : undefined;
  const gymDetail = detail && gym ? gymSheet(detail, gym, openDetail) : null;

  async function move(target: string) {
    if (!day?.run) return;
    const original = day.run.date;
    try {
      await api(`/plan/sessions/${day.run.id}/date`, { method: 'PUT', body: JSON.stringify({ date: target }) });
      closeDetail();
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

  const goToday = () => { setMonth(`${today().slice(0, 8)}01`); setSelected(today()); };
  const nav = (
    <div className="row" style={{ gap: 6 }}>
      <button type="button" className="chip icon" aria-label="Mes anterior" onClick={() => setMonth(shiftMonth(month, -1))}><Icon name="chev" small style={{ transform: 'rotate(180deg)' }} /></button>
      <button type="button" className="chip" onClick={goToday}>Hoy</button>
      <button type="button" className="chip icon" aria-label="Mes siguiente" onClick={() => setMonth(shiftMonth(month, 1))}><Icon name="chev" small /></button>
    </div>
  );

  return (
    <Screen title={monthLabel} subtitle={month.slice(0, 4)} action={nav}>
      <MonthGrid month={month} byDate={byDate} selected={selected} today={today()} onSelect={setSelected} onSwipe={(by) => setMonth(shiftMonth(month, by))} label={`${monthLabel} ${month.slice(0, 4)}`} />

      {data && (
        <div className="card" role="group" aria-label={`Resumen de ${monthLabel.toLowerCase()}`}>
          <div className="stat3">
            <div><div className="sv num">{km(Math.round(summary.km * 10) / 10)}</div><div className="sl">Corridos</div></div>
            <div><div className="sv num">{summary.runsDone} de {summary.runsPlanned}</div><div className="sl">Sesiones</div></div>
            <div><div className="sv num">{summary.gymDone} de {summary.gymPlanned}</div><div className="sl">Gimnasio</div></div>
          </div>
        </div>
      )}

      <div className="grphead"><span>{longDate(selected)}</span></div>
      {!data && <Pending error={error} onRetry={reload} />}
      {day?.run && (
        <DayCard label={`Running: ${day.run.title}`} icon="run" color={KIND_COLOR[day.run.kind]} title={day.run.title}
          tag={day.run.status === 'done' ? 'Hecha' : day.run.status === 'missed' ? 'Salteada' : KIND_LABEL[day.run.kind]} onOpen={() => openDetail(`running:${day.run!.id}`)} />
      )}
      {day && day.done.runs.filter((r) => r.id !== day.run?.activityId).map((r) => (
        <div className="card" key={r.id} role="group" aria-label={`Corrida extra: ${r.name}`}>
          <div className="kicker"><Icon name="run" small />Corrida extra</div><div className="h2">{r.name}</div>
          <div className="btns"><button type="button" className="btn" onClick={() => void openRunChat(r.id)}><Icon name="chat" small />Charlar sobre esto</button></div>
        </div>
      ))}
      {day?.gym && (
        <DayCard label={`Gimnasio: ${day.gym}`} icon="gym" color={KIND_COLOR.gym} title={day.gym} tag={day.done.gym ? 'Hecho' : 'Por hacer'}
          onOpen={() => openDetail(gymDone ? `sesion:${gymDone.id}` : 'gym-hacer')} />
      )}
      {data && (!day || (!day.run && !day.gym && day.done.runs.length === 0)) && <Empty>Día libre.</Empty>}

      <Sheet open={detail === `running:${day?.run?.id}`} title={day?.run?.title ?? ''} onClose={closeDetail}>
        {day?.run && <SessionCard session={day.run} kicker="Running" />}
        {day?.run?.status === 'planned' && (
          <div className="btns"><button type="button" className="btn" onClick={() => openDetail('mover')}><Icon name="cal" />Mover a otro día</button></div>
        )}
      </Sheet>
      <Sheet open={detail === 'gym-hacer' && !!day?.gym} title={`${day?.gym ?? ''} · por hacer`} onClose={closeDetail}>
        {day?.gym && <GymToDo name={day.gym} gym={gym} />}
      </Sheet>
      <Sheet open={gymDetail !== null} title={gymDetail?.title ?? ''} onClose={closeDetail}>
        {gymDetail?.body}
        {gymDetail?.topic && (
          <div className="btns"><button type="button" className="btn" onClick={() => openGymChat(gymDetail.topic!)}><Icon name="chat" small />Chatear sobre esto</button></div>
        )}
      </Sheet>
      <Sheet open={detail === 'mover'} title="Mover a otro día" onClose={closeDetail}>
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
