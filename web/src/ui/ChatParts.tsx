import { useState } from 'react';
import { Link } from 'react-router';
import { stepLines, totalMinutes, type ActionState, type ChatAction, type ChatPart, type PanelBlock, type SeriesMetric } from '@panel/core';
import { api } from '../lib/api';
import { clock, dayAndDate, hoursMinutes, num, pace, shortDate, weekdayShort } from '../lib/format';
import { ChatText } from './ChatText';
import { AXIS_TEXT, ScrubMark, StageBar, TrendLine, useScrub } from './charts';

const TREND_COLOR: Record<SeriesMetric, string> = {
  vdot: '#0a84ff', hrv: '#30d158', restingHr: '#ff453a', sleepScore: '#b26bff', steps: '#ffd60a', weight: '#64d2ff', km: '#ff9f0a',
};
const decimals = (metric: SeriesMetric) => (metric === 'vdot' || metric === 'weight' || metric === 'km' ? 1 : 0);

function Trend({ block }: { block: Extract<PanelBlock, { type: 'trend' }> }) {
  const unit = block.unit ? ` ${block.unit}` : '';
  return (
    <TrendLine values={block.points.map((p) => p.value)} labels={block.points.map((p) => shortDate(p.date))} color={TREND_COLOR[block.metric]}
      label={block.title} format={(v) => `${num(v, decimals(block.metric))}${unit}`} band={block.points.some((p) => p.low != null) ? block.points.map((p) => ({ low: p.low ?? null, high: p.high ?? null })) : undefined} />
  );
}

/** Temperature and dew point by hour, with the best hour to run shaded. */
function Forecast({ block }: { block: Extract<PanelBlock, { type: 'forecast' }> }) {
  const temps = block.hours.map((h) => h.tempC);
  const dews = block.hours.map((h) => h.dewC).filter((v): v is number => v !== undefined);
  const min = Math.min(...temps, ...dews);
  const max = Math.max(...temps, ...dews);
  const x = (i: number) => 12 + (i * 276) / Math.max(1, block.hours.length - 1);
  const y = (v: number) => (max === min ? 50 : 86 - ((v - min) / (max - min)) * 70);
  const line = (values: (number | undefined)[]) => values.flatMap((v, i) => (v === undefined ? [] : [`${x(i)},${y(v)}`])).join(' ');
  const best = block.hours.findIndex((h) => h.time === block.best);
  const hourOf = (time: string) => time.slice(11, 16);
  const label = `${block.title}: de ${num(Math.min(...temps))} a ${num(Math.max(...temps))} °C${best >= 0 ? `, mejor hora ${hourOf(block.best!)}` : ''}`;
  const { ref, index } = useScrub(block.hours.map((_, i) => x(i)));
  const hour = index === null ? null : block.hours[index]!;
  return (
    <>
      <svg ref={ref} className="scrub" viewBox="0 0 300 108" style={{ width: '100%' }} role="img" aria-label={label}>
        {best >= 0 && <rect x={x(best) - 10} y="14" width="20" height="78" rx="4" fill="rgba(48,209,88,.16)" />}
        {best >= 0 && !hour && <text x={Math.min(Math.max(x(best), 30), 270)} y="10" textAnchor="middle" fontSize={AXIS_TEXT} fill="#5be37f">mejor {hourOf(block.best!)}</text>}
        <polyline points={line(temps)} fill="none" stroke="#ff9f0a" strokeWidth="2.2" strokeLinejoin="round" />
        {dews.length > 0 && <polyline points={line(block.hours.map((h) => h.dewC))} fill="none" stroke="#64d2ff" strokeWidth="2.2" strokeDasharray="5 3" />}
        <text x="12" y="102" fontSize={AXIS_TEXT} fill="rgba(235,235,245,.45)">{hourOf(block.hours[0]!.time)}</text>
        <text x="288" y="102" fontSize={AXIS_TEXT} fill="rgba(235,235,245,.45)" textAnchor="end">{hourOf(block.hours.at(-1)!.time)}</text>
        {hour && <ScrubMark x={x(index!)} y={y(hour.tempC)} bottom={92}
          text={`${hourOf(hour.time)} · ${num(hour.tempC)} °C${hour.dewC === undefined ? '' : ` · rocío ${num(hour.dewC)} °C`}`} />}
      </svg>
      <div className="leg"><span><i style={{ background: '#ff9f0a' }} />temperatura</span>{dews.length > 0 && <span><i style={{ background: '#64d2ff' }} />punto de rocío</span>}</div>
    </>
  );
}

function Night({ block }: { block: Extract<PanelBlock, { type: 'night' }> }) {
  const s = block.stages;
  return (
    <div role="img" aria-label={`${block.title}: profundo ${hoursMinutes(s.deep)}, ligero ${hoursMinutes(s.light)}, REM ${hoursMinutes(s.rem)}, despierto ${hoursMinutes(s.awake)}`}>
      <StageBar {...s} />
      <div className="leg">
        <span><i style={{ background: 'var(--deep)' }} />profundo {hoursMinutes(s.deep)}</span>
        <span><i style={{ background: 'var(--light)' }} />ligero {hoursMinutes(s.light)}</span>
        <span><i style={{ background: 'var(--rem)' }} />REM {hoursMinutes(s.rem)}</span>
        <span><i style={{ background: 'var(--awake)' }} />despierto {hoursMinutes(s.awake)}</span>
      </div>
    </div>
  );
}

function Similar({ block }: { block: Extract<PanelBlock, { type: 'similar' }> }) {
  return (
    <table className="chat-table" aria-label={block.title}>
      <thead><tr><th>Fecha</th><th>Km</th><th>Ritmo</th><th>FC</th><th>Temp.</th></tr></thead>
      <tbody>
        {block.runs.map((r) => (
          <tr key={r.date} className={r.current ? 'current' : undefined}>
            <td>{shortDate(r.date)}</td><td>{num(r.km, 1)}</td><td>{r.paceSec === null ? '—' : pace(r.paceSec)}</td>
            <td>{r.avgHr ?? '—'}</td><td>{r.tempC === null ? '—' : `${num(r.tempC)}°`}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

/** On a treadmill: the pace at the speed the athlete said, or the plan's range. km/h are only for the watch's notes. */
function treadmillPaceText({ kmh: [slow, fast], from }: NonNullable<Extract<PanelBlock, { type: 'series' }>['treadmill']>): string {
  const paces = slow === fast ? pace(3600 / fast) : `${clock(3600 / fast)}–${pace(3600 / slow)}`;
  return `${paces} · ${from === 'athlete' ? 'según tu aclaración' : 'del plan'}`;
}

/** On a treadmill the watch's pace and distance are wrong, so the table drops them and says the real pace above. */
function Series({ block }: { block: Extract<PanelBlock, { type: 'series' }> }) {
  const onTreadmill = block.treadmill !== undefined;
  return (
    <>
      {block.treadmill && <div className="mut" style={{ marginBottom: 6 }}>{treadmillPaceText(block.treadmill)}</div>}
      <table className="chat-table" aria-label={block.title}>
        <thead><tr><th>#</th><th>Tiempo</th>{!onTreadmill && <><th>Dist.</th><th>Ritmo</th></>}<th>FC estable</th><th>Máx.</th></tr></thead>
        <tbody>
          {block.reps.map((r) => (
            <tr key={r.n}>
              <td>{r.n}</td><td className="num">{clock(r.seconds)}</td>
              {!onTreadmill && <><td className="num">{num(r.meters / 1000, 1)} km</td><td className="num">{r.paceSecKm === null ? '—' : pace(r.paceSecKm)}</td></>}
              <td className="num">{r.steadyHr ?? '—'}</td><td className="num">{r.maxHr ?? '—'}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </>
  );
}

/** Heart rate over the run, with the easy ceiling dashed. */
function HeartRate({ block }: { block: Extract<PanelBlock, { type: 'hr' }> }) {
  const hrs = block.points.map((p) => p.hr);
  const lo = Math.min(...hrs, block.ceiling) - 5;
  const hi = Math.max(...hrs, block.ceiling) + 5;
  const end = block.points.at(-1)?.t ?? 1;
  const x = (t: number) => 8 + (t / end) * 284;
  const y = (hr: number) => 8 + (1 - (hr - lo) / (hi - lo)) * 84;
  const line = block.points.map((p, i) => `${i ? 'L' : 'M'}${x(p.t).toFixed(1)},${y(p.hr).toFixed(1)}`).join(' ');
  const { ref, index } = useScrub(block.points.map((p) => x(p.t)));
  const point = index === null ? null : block.points[index]!;
  return (
    <>
      <svg ref={ref} className="scrub" viewBox="0 0 300 108" style={{ width: '100%' }} role="img"
        aria-label={`FC durante la corrida: de ${Math.min(...hrs)} a ${Math.max(...hrs)} lpm, techo de suave ${block.ceiling}`}>
        <line x1="8" x2="292" y1={y(block.ceiling)} y2={y(block.ceiling)} stroke="#ff9f0a" strokeDasharray="4 3" />
        <path d={line} fill="none" stroke="#ff453a" strokeWidth="2" />
        <text x="292" y={y(block.ceiling) - 4} fontSize={AXIS_TEXT} fill="#ff9f0a" textAnchor="end">techo {block.ceiling}</text>
        <text x="8" y="104" fontSize={AXIS_TEXT} fill="rgba(235,235,245,.45)">0</text>
        <text x="292" y="104" fontSize={AXIS_TEXT} fill="rgba(235,235,245,.45)" textAnchor="end">{Math.round(end / 60)} min</text>
        {point && <ScrubMark x={x(point.t)} y={y(point.hr)} text={`min ${Math.round(point.t / 60)} · ${point.hr} lpm`} bottom={92} />}
      </svg>
      <div className="kv"><span>{num(block.minutesAbove)} min arriba del techo de suave</span></div>
      {block.paceAtHr && <div className="kv"><span>A {block.paceAtHr.hr} lpm: {pace(block.paceAtHr.secKm)}</span></div>}
    </>
  );
}

const setsText = (sets: { w: number; r: number }[]) => sets.map((s) => `${num(s.w, s.w % 1 ? 1 : 0)} × ${s.r}`).join(' · ');

function Gym({ block }: { block: Extract<PanelBlock, { type: 'gym' }> }) {
  return (
    <table className="chat-table" aria-label={block.title}>
      <thead><tr><th>Fecha</th><th>Series (kg × reps)</th></tr></thead>
      <tbody>
        {block.sessions.map((s) => <tr key={s.date}><td>{shortDate(s.date)}</td><td className="num">{setsText(s.sets)}</td></tr>)}
      </tbody>
    </table>
  );
}

const RUN_DOT = { done: { fill: '#30d158', stroke: '#30d158' }, planned: { fill: 'none', stroke: '#30d158' }, missed: { fill: 'none', stroke: '#ff453a' } } as const;
const RUN_NAME = { done: 'corrida hecha', planned: 'corrida por hacer', missed: 'corrida no hecha' } as const;

function Week({ block }: { block: Extract<PanelBlock, { type: 'week' }> }) {
  const what = (d: (typeof block.days)[number]) => [d.run && RUN_NAME[d.run], d.gym && 'gimnasio'].filter(Boolean).join(' y ') || 'nada';
  const label = block.days.map((d) => `${weekdayShort(d.date)}: ${what(d)}`).join(', ');
  const cx = (i: number) => 21 + i * 43;
  const { ref, index } = useScrub(block.days.map((_, i) => cx(i)));
  const day = index === null ? null : block.days[index]!;
  return (
    <>
      <svg ref={ref} className="scrub" viewBox="0 0 300 64" style={{ width: '100%' }} role="img" aria-label={label}>
        <g transform="translate(0 18)">
        {block.days.map((d, i) => {
          const x = cx(i);
          return (
            <g key={d.date}>
              {d.run ? <circle cx={x} cy="12" r="7" fill={RUN_DOT[d.run].fill} stroke={RUN_DOT[d.run].stroke} strokeWidth="2" /> : <circle cx={x} cy="12" r="2" fill="rgba(255,255,255,.2)" />}
              {d.gym && <circle cx={x} cy="27" r="3.5" fill="#bf5af2" />}
              <text x={x} y="43" fontSize={AXIS_TEXT} textAnchor="middle" fill="rgba(235,235,245,.45)">{weekdayShort(d.date)}</text>
            </g>
          );
        })}
        </g>
        {day && <ScrubMark x={cx(index!)} text={`${dayAndDate(day.date)} · ${what(day)}`} bottom={22} />}
      </svg>
      <div className="kv"><span>Corridas</span><b className="num">{block.runs.done} de {block.runs.planned}</b></div>
      <div className="kv"><span>Gimnasio</span><b className="num">{block.gym} sesiones</b></div>
      {block.vdot && <div className="kv"><span>VDOT</span><b className="num">{num(block.vdot.from, 1)} → {num(block.vdot.to, 1)}</b></div>}
      {block.sleepHours !== null && <div className="kv"><span>Sueño medio</span><b className="num">{hoursMinutes(block.sleepHours)}</b></div>}
    </>
  );
}

function Block({ block }: { block: PanelBlock }) {
  return (
    <div className="blk">
      <div className="blk-title">{block.title}<span>calculado por el panel</span></div>
      {block.type === 'trend' && <Trend block={block} />}
      {block.type === 'forecast' && <Forecast block={block} />}
      {block.type === 'night' && <Night block={block} />}
      {block.type === 'similar' && <Similar block={block} />}
      {block.type === 'week' && <Week block={block} />}
      {block.type === 'gym' && <Gym block={block} />}
      {block.type === 'series' && <Series block={block} />}
      {block.type === 'hr' && <HeartRate block={block} />}
    </div>
  );
}

const ACTION_TEXT = {
  workout: { group: 'Corrida a medida', apply: () => 'Mandar al reloj', done: () => '✓ En el calendario y en el reloj', failed: 'No se pudo agendar' },
  move: { group: 'Mover', apply: () => 'Mover', done: (a: ChatAction) => `✓ Movida al ${a.type === 'move' ? dayAndDate(a.to) : ''}`, failed: 'No se pudo mover' },
  watch: { group: 'Mandar al reloj', apply: (a: ChatAction) => `Mandar versión ${a.type === 'watch' && a.surface === 'treadmill' ? 'cinta' : 'calle'}`, done: () => '✓ En el reloj', failed: 'No se pudo mandar al reloj' },
  gymnote: { group: 'Nota en openGym', apply: () => 'Dejar la nota', done: () => '✓ Nota en openGym', failed: 'No se pudo escribir en openGym' },
} as const;

function WorkoutSteps({ workout, steps }: Extract<ChatAction, { type: 'workout' }>) {
  const minutes = totalMinutes(steps);
  const about = [dayAndDate(workout.date), workout.surface === 'street' ? 'Calle' : 'Cinta', minutes !== null && `${Math.round(minutes)} min en total`];
  return (
    <>
      <div className="mut">{about.filter(Boolean).join(' · ')}</div>
      <ol className="steps">{stepLines(steps, workout.surface).map((line, i) => <li key={i}>{line}</li>)}</ol>
    </>
  );
}

/** A change the coach proposes. Nothing happens until it is tapped; the result stays on the card. */
function Action({ action, path }: { action: ChatAction; path: string }) {
  const [state, setState] = useState<ActionState>(action.state);
  const [busy, setBusy] = useState(false);
  const [decided, setDecided] = useState(false); // in this visit: only then the result comes in moving
  const settles = decided ? ' settles' : '';
  const text = ACTION_TEXT[action.type];
  async function decide(decision: 'apply' | 'dismiss') {
    setBusy(true);
    try {
      setState((await api<{ state: ActionState }>(path, { method: 'POST', body: JSON.stringify({ decision }) })).state);
    } catch {
      setState('failed');
    } finally {
      setDecided(true);
      setBusy(false);
    }
  }
  return (
    <div className="change" role="group" aria-label={`${text.group} ${action.title}`}>
      <div className="change-lab">{action.title}</div>
      {action.type === 'workout' && <WorkoutSteps {...action} />}
      {action.type === 'move' && <div className="kv"><span>{text.group}</span><b className="num">{dayAndDate(action.from)} → {dayAndDate(action.to)}</b></div>}
      {action.type === 'gymnote' && (
        <>
          <div style={{ margin: '4px 0' }}>{action.text}</div>
          <div className="mut3">El peso lo cambiás vos en openGym.</div>
        </>
      )}
      {state === 'pending' && (
        <div className="btns">
          <button type="button" className="btn pri" disabled={busy} onClick={() => void decide('apply')}>{text.apply(action)}</button>
          <button type="button" className="btn" disabled={busy} onClick={() => void decide('dismiss')}>No</button>
        </div>
      )}
      {state === 'done' && <div className={`change-done${settles}`}>{text.done(action)}</div>}
      {state === 'dismissed' && <div className={`change-off${settles}`}>{action.type === 'gymnote' ? 'Descartado · openGym sigue igual' : 'Descartado · el plan sigue igual'}</div>}
      {state === 'failed' && (
        <>
          <div className={`change-fail${settles}`}>{text.failed}</div>
          <div className="btns"><button type="button" className="btn pri" disabled={busy} onClick={() => void decide('apply')}>Reintentar</button></div>
        </>
      )}
    </div>
  );
}

/** One coach message: text, panel blocks, actions and small notes, in the order the coach wrote them. */
export function ChatParts({ parts, actionPath }: { parts: ChatPart[]; actionPath: (index: number) => string }) {
  return (
    <>
      {parts.map((p, i) => {
        if (p.kind === 'text') return <ChatText key={i} text={p.text} />;
        if (p.kind === 'block') return <Block key={i} block={p.block} />;
        if (p.kind === 'missing') return <div key={i} className="blk mut3">{p.text}</div>;
        if (p.kind === 'action') return <Action key={i} action={p.action} path={actionPath(i)} />;
        return null;
      })}
    </>
  );
}

/** What the coach saved about you, shown under its message. */
export function ChatNotes({ parts }: { parts: ChatPart[] }) {
  return (
    <>
      {parts.filter((p) => p.kind === 'note').map((p, i) => (
        <div key={i} className="chat-note" role="note">{p.text} · <Link to="/ajustes/memoria">Ver o editar</Link></div>
      ))}
    </>
  );
}
