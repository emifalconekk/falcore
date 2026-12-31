import { useId, useState } from 'react';
import { Link } from 'react-router';
import { stepLines, totalMinutes, type ActionState, type ChatAction, type ChatPart, type PanelBlock, type SeriesMetric } from '@panel/core';
import { api } from '../lib/api';
import { clock, dayAndDate, hoursMinutes, num, pace, shortDate, weekdayShort } from '../lib/format';
import { ChatText } from './ChatText';
import { ACCENT, AXIS, AXIS_TEXT, CONTEXT, ScrubMark, StageBar, TrendLine, useScrub } from './charts';
import { signed, Stats } from './SheetParts';

const decimals = (metric: SeriesMetric) => (metric === 'vdot' || metric === 'weight' || metric === 'km' ? 1 : 0);

/** Where the metric is now, how much it moved, and the line in between. */
function Trend({ block }: { block: Extract<PanelBlock, { type: 'trend' }> }) {
  const digits = decimals(block.metric);
  const unit = block.unit ? ` ${block.unit}` : '';
  const known = block.points.filter((p) => p.value !== null);
  const [first, last] = [known[0], known.at(-1)];
  return (
    <>
      {first && last && first !== last && (
        <div className="trend-head">
          <div className="big">{num(last.value!, digits)}{block.unit && <small>{block.unit}</small>}</div>
          <span>{signed(last.value! - first.value!, block.unit, digits).trim()} desde el {shortDate(first.date)}</span>
        </div>
      )}
      <TrendLine values={block.points.map((p) => p.value)} labels={block.points.map((p) => shortDate(p.date))}
        label={block.title} format={(v) => `${num(v, digits)}${unit}`} band={block.points.some((p) => p.low != null) ? block.points.map((p) => ({ low: p.low ?? null, high: p.high ?? null })) : undefined} />
    </>
  );
}

/** Temperature and dew point by hour, with the best hour to run shaded. */
function Forecast({ block }: { block: Extract<PanelBlock, { type: 'forecast' }> }) {
  const temps = block.hours.map((h) => h.tempC);
  const dews = block.hours.map((h) => h.dewC).filter((v): v is number => v !== undefined);
  const min = Math.min(...temps, ...dews);
  const max = Math.max(...temps, ...dews);
  const x = (i: number) => 12 + (i * 276) / Math.max(1, block.hours.length - 1);
  const y = (v: number) => (max === min ? 60 : 98 - ((v - min) / (max - min)) * 70);
  const line = (values: (number | undefined)[]) => values.flatMap((v, i) => (v === undefined ? [] : [`${x(i)},${y(v)}`])).join(' ');
  const best = block.hours.findIndex((h) => h.time === block.best);
  const hourOf = (time: string) => time.slice(11, 16);
  const label = `${block.title}: de ${num(Math.min(...temps))} a ${num(Math.max(...temps))} °C${best >= 0 ? `, mejor hora ${hourOf(block.best!)}` : ''}`;
  const { ref, index } = useScrub(block.hours.map((_, i) => x(i)));
  const hour = index === null ? null : block.hours[index]!;
  return (
    <>
      <svg ref={ref} className="scrub" viewBox="0 0 300 126" style={{ width: '100%' }} role="img" aria-label={label}>
        {best >= 0 && <rect x={x(best) - 10} y="20" width="20" height="86" rx="4" fill="var(--fill2)" />}
        {best >= 0 && !hour && <text x={Math.min(Math.max(x(best), 42), 258)} y="13" textAnchor="middle" fontSize={AXIS_TEXT} fontWeight="600" fill="#fff">mejor {hourOf(block.best!)}</text>}
        <polyline points={line(temps)} fill="none" stroke={ACCENT} strokeWidth="2.5" strokeLinejoin="round" />
        {dews.length > 0 && <polyline points={line(block.hours.map((h) => h.dewC))} fill="none" stroke={AXIS} strokeWidth="2" strokeDasharray="5 3" />}
        <text x="12" y="122" fontSize={AXIS_TEXT} fill={AXIS}>{hourOf(block.hours[0]!.time)}</text>
        <text x="288" y="122" fontSize={AXIS_TEXT} fill={AXIS} textAnchor="end">{hourOf(block.hours.at(-1)!.time)}</text>
        {hour && <ScrubMark x={x(index!)} y={y(hour.tempC)} bottom={106}
          text={`${hourOf(hour.time)} · ${num(hour.tempC)} °C${hour.dewC === undefined ? '' : ` · rocío ${num(hour.dewC)} °C`}`} />}
      </svg>
      <div className="leg"><span><i style={{ background: ACCENT }} />temperatura</span>{dews.length > 0 && <span><i style={{ background: AXIS }} />punto de rocío</span>}</div>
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
    <table aria-label={block.title}>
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

/** One bar per rep, taller when faster, with its pace on top and its heart rate below; the fastest wears the accent. The table under it says the same in words. */
function RepBars({ reps }: { reps: { n: number; paceSecKm: number | null; steadyHr: number | null }[] }) {
  const paces = reps.map((r) => r.paceSecKm!);
  const [fast, slow] = [Math.min(...paces), Math.max(...paces)];
  const w = (300 - 6 * (reps.length - 1)) / reps.length;
  const height = (pace: number) => 30 + (slow === fast ? 20 : ((slow - pace) / (slow - fast)) * 44);
  return (
    <svg viewBox="0 0 300 116" style={{ width: '100%', marginTop: 12 }} aria-hidden="true">
      {reps.map((r, i) => {
        const [x, h] = [i * (w + 6), height(r.paceSecKm!)];
        return (
          <g key={r.n}>
            <rect className="grow" x={x} y={96 - h} width={w} height={h} rx="3" fill={r.paceSecKm === fast ? ACCENT : CONTEXT} />
            <text x={x + w / 2} y={90 - h} textAnchor="middle" fontSize="14" fontWeight="600" fill="#fff">{clock(r.paceSecKm!)}</text>
            <text x={x + w / 2} y="112" textAnchor="middle" fontSize={AXIS_TEXT} fill={AXIS}>{r.steadyHr ?? '—'}</text>
          </g>
        );
      })}
    </svg>
  );
}

const MAX_BARS = 7;
const average = (values: (number | null)[]) => {
  const known = values.filter((v): v is number => v !== null);
  return known.length ? known.reduce((sum, v) => sum + v, 0) / known.length : null;
};
const beats = (hr: number | null) => (hr === null ? '—' : `${Math.round(hr)} lpm`);

function seriesStats({ reps, treadmill }: Extract<PanelBlock, { type: 'series' }>): [string, string][] {
  const meters = reps.reduce((sum, r) => sum + r.meters, 0);
  const seconds = reps.reduce((sum, r) => sum + r.seconds, 0);
  const tops = reps.map((r) => r.maxHr).filter((v): v is number => v !== null);
  return [
    ...(treadmill || !meters ? [] : [['Ritmo medio', pace((seconds / meters) * 1000)] as [string, string]]),
    ['FC estable', beats(average(reps.map((r) => r.steadyHr)))],
    ['FC máxima', beats(tops.length ? Math.max(...tops) : null)],
  ];
}

/** On a treadmill the watch's pace and distance are wrong, so the table drops them and says the real pace above. */
function Series({ block }: { block: Extract<PanelBlock, { type: 'series' }> }) {
  const onTreadmill = block.treadmill !== undefined;
  return (
    <>
      {block.treadmill && <div className="mut">{treadmillPaceText(block.treadmill)}</div>}
      {block.reps.length > 1 && <Stats items={seriesStats(block)} />}
      {!onTreadmill && block.reps.length > 1 && block.reps.length <= MAX_BARS && block.reps.every((r) => r.paceSecKm !== null) && <RepBars reps={block.reps} />}
      <table style={{ marginTop: 14 }} aria-label={block.title}>
        <thead><tr><th>#</th><th>Tiempo</th>{!onTreadmill && <><th>Dist.</th><th>Ritmo</th></>}<th>{onTreadmill ? 'FC estable' : 'FC'}</th><th>Máx.</th></tr></thead>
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

/** Heart rate over the run: gray under the easy ceiling, the accent over it. */
function HeartRate({ block }: { block: Extract<PanelBlock, { type: 'hr' }> }) {
  const id = useId();
  const hrs = block.points.map((p) => p.hr);
  const lo = Math.min(...hrs, block.ceiling) - 5;
  const hi = Math.max(...hrs, block.ceiling) + 5;
  const end = block.points.at(-1)?.t ?? 1;
  const x = (t: number) => (t / end) * 300;
  const y = (hr: number) => 24 + (1 - (hr - lo) / (hi - lo)) * 84;
  const ceiling = y(block.ceiling);
  const line = block.points.map((p, i) => `${i ? 'L' : 'M'}${x(p.t).toFixed(1)},${y(p.hr).toFixed(1)}`).join(' ');
  const { ref, index } = useScrub(block.points.map((p) => x(p.t)));
  const point = index === null ? null : block.points[index]!;
  return (
    <>
      <div className="mut">{num(block.minutesAbove)} min arriba del techo de suave, que es {block.ceiling}</div>
      <svg ref={ref} className="scrub" viewBox="0 0 300 132" style={{ width: '100%' }} role="img"
        aria-label={`FC durante la corrida: de ${Math.min(...hrs)} a ${Math.max(...hrs)} lpm, techo de suave ${block.ceiling}`}>
        <defs>
          <clipPath id={`${id}over`}><rect width="300" height={ceiling} /></clipPath>
          <clipPath id={`${id}under`}><rect y={ceiling} width="300" height={132 - ceiling} /></clipPath>
        </defs>
        <path d={`${line} L300,${ceiling} L0,${ceiling} Z`} fill={ACCENT} opacity=".25" clipPath={`url(#${id}over)`} />
        <line x1="0" x2="300" y1={ceiling} y2={ceiling} stroke={CONTEXT} />
        <path d={line} fill="none" stroke="var(--soft)" strokeWidth="2.5" strokeLinejoin="round" clipPath={`url(#${id}under)`} />
        <path d={line} fill="none" stroke={ACCENT} strokeWidth="2.5" strokeLinejoin="round" clipPath={`url(#${id}over)`} />
        {!point && <text x="0" y={ceiling - 5} fontSize={AXIS_TEXT} fill={AXIS} stroke="#000" strokeWidth="4" paintOrder="stroke">{block.ceiling}</text>}
        <text x="0" y="127" fontSize={AXIS_TEXT} fill={AXIS}>0 min</text>
        <text x="300" y="127" fontSize={AXIS_TEXT} fill={AXIS} textAnchor="end">{Math.round(end / 60)} min</text>
        {point && <ScrubMark x={x(point.t)} y={y(point.hr)} text={`min ${Math.round(point.t / 60)} · ${point.hr} lpm`} bottom={110} />}
      </svg>
      {block.paceAtHr && <div className="kv" style={{ marginTop: 8 }}><span>A {block.paceAtHr.hr} lpm: {pace(block.paceAtHr.secKm)}</span></div>}
    </>
  );
}

const setsText = (sets: { w: number; r: number }[]) => sets.map((s) => `${num(s.w, s.w % 1 ? 1 : 0)} × ${s.r}`).join(' · ');

function Gym({ block }: { block: Extract<PanelBlock, { type: 'gym' }> }) {
  return (
    <table aria-label={block.title}>
      <thead><tr><th>Fecha</th><th>Series (kg × reps)</th></tr></thead>
      <tbody>
        {block.sessions.map((s) => <tr key={s.date}><td>{shortDate(s.date)}</td><td className="num">{setsText(s.sets)}</td></tr>)}
      </tbody>
    </table>
  );
}

/** Full once done, an outline to do, dashed when skipped: the same marks as the calendar. */
const RUN_DOT = { done: { fill: 'var(--soft)', stroke: 'var(--soft)' }, planned: { fill: 'none', stroke: 'var(--mid)' }, missed: { fill: 'none', stroke: 'var(--mid)', strokeDasharray: '4 3' } } as const;
const RUN_NAME = { done: 'corrida hecha', planned: 'corrida por hacer', missed: 'corrida no hecha' } as const;

function Week({ block }: { block: Extract<PanelBlock, { type: 'week' }> }) {
  const what = (d: (typeof block.days)[number]) => [d.run && RUN_NAME[d.run], d.gym && 'gimnasio'].filter(Boolean).join(' y ') || 'nada';
  const label = block.days.map((d) => `${weekdayShort(d.date)}: ${what(d)}`).join(', ');
  const cx = (i: number) => 21 + i * 43;
  const { ref, index } = useScrub(block.days.map((_, i) => cx(i)));
  const day = index === null ? null : block.days[index]!;
  return (
    <>
      <svg ref={ref} className="scrub" viewBox="0 0 300 84" style={{ width: '100%' }} role="img" aria-label={label}>
        <g transform="translate(0 24)">
        {block.days.map((d, i) => {
          const x = cx(i);
          return (
            <g key={d.date}>
              {d.run ? <circle cx={x} cy="12" r="10" strokeWidth="2" {...RUN_DOT[d.run]} /> : <circle cx={x} cy="12" r="2" fill={CONTEXT} />}
              {d.gym && <circle cx={x} cy="31" r="3" fill="var(--soft)" />}
              <text x={x} y="54" fontSize={AXIS_TEXT} textAnchor="middle" fill={AXIS}>{weekdayShort(d.date)}</text>
            </g>
          );
        })}
        </g>
        {day && <ScrubMark x={cx(index!)} text={`${dayAndDate(day.date)} · ${what(day)}`} bottom={24} />}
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
      <h4 className="blk-title">{block.title}</h4>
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
      <div className="over">{text.group}</div>
      <div className="change-lab">{action.title}</div>
      {action.type === 'workout' && <WorkoutSteps {...action} />}
      {action.type === 'move' && <div className="change-when">{dayAndDate(action.from)} → {dayAndDate(action.to)}</div>}
      {action.type === 'gymnote' && (
        <>
          <div className="change-when">{action.text}</div>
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
        if (p.kind === 'missing') return <div key={i} className="blk mut">{p.text}</div>;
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
