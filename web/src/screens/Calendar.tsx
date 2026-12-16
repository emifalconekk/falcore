import { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router';
import type { CalendarDay, GymView } from '@panel/core';
import { useRunChat } from '../lib/runChat';
import { prefetch, useApi } from '../lib/api';
import { km, longDate, monthName, shortDate, whole } from '../lib/format';
import { Icon } from '../ui/Icon';
import { Empty, Pending, Screen } from '../ui/Screen';
import { SessionCard } from '../ui/SessionCard';
import { Sheet, useSheetParam } from '../ui/Sheet';
import { MoveSheet } from '../ui/MoveSheet';
import { KIND_COLOR, MonthGrid, MonthLegend, monthPath, MonthSkeleton, monthSummary, shiftMonth } from './CalendarMonth';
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
  const { data: loaded, dataPath, error, reload: reloadMonth } = useApi<CalendarDay[]>(monthPath(month));
  // Until its own answer arrives, useApi may still hold the month before: that one is not this month.
  const data = dataPath === monthPath(month) ? loaded : null;
  const { data: dayDetail, reload: reloadDay } = useApi<CalendarDay>(`/calendar/day/${selected}`);
  const moveOptions = dayDetail?.date === selected ? dayDetail.moveOptions : [];
  const reload = () => { reloadMonth(); reloadDay(); };
  // The months on each side are asked ahead, so swiping lands on a month that already has its sessions.
  useEffect(() => {
    if (!data) return;
    prefetch(monthPath(shiftMonth(month, 1)));
    prefetch(monthPath(shiftMonth(month, -1)));
  }, [data, month]);
  const { data: gym } = useApi<GymView>('/gym');
  const byDate = useMemo(() => new Map((data ?? []).map((d) => [d.date, d])), [data]);
  const day = byDate.get(selected);
  const monthLabel = monthName(Number(month.slice(5, 7)) - 1);
  const summary = monthSummary((data ?? []).filter((d) => d.date.slice(0, 7) === month.slice(0, 7)), today());
  const gymDone = day?.done.gym ? gym?.sessions.find((s) => s.date === selected) : undefined;
  const gymDetail = detail && gym ? gymSheet(detail, gym, openDetail) : null;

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
      {data ? (
        <MonthGrid month={month} byDate={byDate} selected={selected} today={today()} onSelect={setSelected} onSwipe={(by) => setMonth(shiftMonth(month, by))} label={`${monthLabel} ${month.slice(0, 4)}`} />
      ) : error ? <Pending error={error} onRetry={reload} /> : <MonthSkeleton />}
      <MonthLegend />

      {data && (
        <div className="card" role="group" aria-label={`Resumen de ${monthLabel.toLowerCase()}`}>
          <div className="stat3">
            <div><div className="sv num">{km(Math.round(summary.km * 10) / 10)}</div><div className="sl">Corridos</div></div>
            <div><div className="sv num">{summary.runsDone} de {summary.runsDue}</div><div className="sl">Sesiones hasta hoy</div></div>
            <div><div className="sv num">{summary.gymDone} de {summary.gymPlanned}</div><div className="sl">Gimnasio</div></div>
          </div>
          {summary.runsLeft > 0 && <div className="mut" style={{ marginTop: 8, textAlign: 'center' }}>{summary.runsLeft} {summary.runsLeft === 1 ? 'sesión' : 'sesiones'} en lo que queda del mes</div>}
        </div>
      )}

      <div className="grphead"><span>{longDate(selected)}</span></div>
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
        {day?.run && <SessionCard session={day.run} kicker="Running" alerts={day.alerts} onMove={moveOptions.length ? () => openDetail('mover') : undefined} />}
        {day?.run?.status === 'planned' && moveOptions.length > 0 && (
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
      {day?.run && (
        <MoveSheet open={detail === 'mover'} sessionId={day.run.id} from={day.run.date} options={moveOptions}
          onClose={closeDetail} onMoved={(date) => { setSelected(date); reload(); }} />
      )}
    </Screen>
  );
}
