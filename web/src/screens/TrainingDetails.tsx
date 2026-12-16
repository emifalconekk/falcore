// Today's training sheets: VDOT, load, the week, the last run, the next race, steps, calories and weight.
import { useState, type ReactNode } from 'react';
import { daysUntil, kgChange, loadZone, nextRace, raceTimeForVdot, weekTotals, type DayTrend, type GoalView, type ProgressView, type TodayView } from '@panel/core';
import { useApi } from '../lib/api';
import { useRunChat } from '../lib/runChat';
import { clock, km, longDate, num, pace, shortDate, weekdayShort, whole } from '../lib/format';
import { Bars, Gauge, TrendLine } from '../ui/charts';
import { GOAL_COLORS } from '../ui/colors';
import { PeriodChart } from '../ui/PeriodChart';
import { historyOf, Kv, mean, present, Reading, Section, signed, Stats } from '../ui/SheetParts';

/** Name, color and meaning of each load zone (acute:chronic ratio). */
export const LOAD_READING = {
  low: ['Bajando', '#64d2ff', 'Esta semana cargaste menos que en las últimas cuatro. Bien para descargar; si dura mucho, perdés forma.'],
  steady: ['En zona', '#30d158', 'Estás cargando parecido a lo que venís haciendo: es el rango donde se progresa con menos riesgo.'],
  high: ['Subiendo rápido', '#ff9f0a', 'Esta semana cargaste bastante más que en las últimas cuatro. Es cuando más aparecen las lesiones: no sumes más.'],
} as const;

const KIND_NAMES = { quality: 'Calidad', long: 'Larga', easy: 'Suave', test: 'Test' } as const;
const STATUS_NAMES = { done: 'Hecha', planned: 'Pendiente', missed: 'No se hizo' } as const;
const RACES = [{ m: 5000, label: '5K' }, { m: 10000, label: '10K' }, { m: 21097.5, label: '21K' }];

/** Charts that need the Progress data load on their own, so the sheet opens instantly. */
function useProgress() {
  return useApi<ProgressView>('/progress').data?.running ?? null;
}

function VdotStaleNotice({ from }: { from: string | null }) {
  const text = from
    ? `Dato viejo: viene de tu sesión del ${shortDate(from)}. No hubo calidad, tests ni carreras en 6 semanas.`
    : 'Dato viejo: no hay sesiones de calidad, tests ni carreras, así que sale de todas tus corridas.';
  return <div className="banner warn" role="status"><span>{text}</span></div>;
}

export function VdotDetail({ vdot, goals }: { vdot: number; goals: GoalView[] }) {
  const running = useProgress();
  const races = goals.filter((g) => g.vdotNeeded !== null);
  const top = Math.max(60, ...races.map((g) => Math.ceil(g.vdotNeeded! / 5) * 5 + 5));
  const series = running?.vdotSeries ?? [];
  return (
    <>
      <div className="row" style={{ justifyContent: 'center' }}>
        <Gauge value={vdot} min={30} max={top} text={num(vdot, 1)} marks={races.map((g, i) => ({ value: g.vdotNeeded!, color: GOAL_COLORS[i % 3]! }))} />
      </div>
      <p className="mut">Cuentan las sesiones de calidad, los tests y las carreras de las últimas 6 semanas; las suaves no lo mueven.</p>
      {running?.vdotStale && <VdotStaleNotice from={running.vdotFrom} />}
      <Section title="Lo que podrías correr hoy">
        <Stats items={RACES.map((r) => [r.label, clock(raceTimeForVdot(r.m, vdot))])} />
      </Section>
      {races.length > 0 && (
        <Section title="Tus metas">
          {races.map((g, i) => {
            const gap = g.vdotNeeded! - vdot;
            return <Kv key={g.id} label={<><i className="dot" style={{ background: GOAL_COLORS[i % 3] }} />{g.label}</>}>{gap > 0 ? `faltan ${num(gap, 1)} de VDOT` : 'ya llegaste'}</Kv>;
          })}
        </Section>
      )}
      <Section title="Cómo viene">
        <PeriodChart metric="vdot" label="VDOT" color="#0a84ff" format={(v) => num(v, 1)} />
        {series.length > 1 && <Kv label={`Desde el ${shortDate(series[0]!.date)}`}>{signed(series.at(-1)!.vdot - series[0]!.vdot, '', 1).trim()}</Kv>}
      </Section>
      {running && running.paces.length > 0 && (
        <Section title="Tus ritmos de entrenamiento">
          <table className="paces">
            <thead><tr><th>Tipo</th><th>Calle</th><th>Cinta</th><th>Pulso</th></tr></thead>
            <tbody>{running.paces.map((p) => <tr key={p.label}><td>{p.label}</td><td className="num">{p.street}</td><td className="num">{p.treadmill}</td><td className="num">{p.hr}</td></tr>)}</tbody>
          </table>
        </Section>
      )}
    </>
  );
}

export function LoadDetail({ ratio }: { ratio: number | null }) {
  const running = useProgress();
  if (ratio === null) return <p className="mut">Hacen falta unas semanas de corridas para calcular tu carga.</p>;
  const [title, color, text] = LOAD_READING[loadZone(ratio)];
  const at = (v: number) => `${Math.min(100, Math.max(0, ((v - 0.4) / 1.4) * 100))}%`;
  const load = (running?.load ?? []).slice(-56);
  return (
    <>
      <div className="big num" style={{ color }}>{num(ratio, 2)}</div>
      <div className="load-scale" aria-hidden="true">
        <span className="band" style={{ left: at(0.8), width: `calc(${at(1.3)} - ${at(0.8)})` }} />
        <i style={{ left: at(ratio) }} />
      </div>
      <div className="load-ticks mut3 num" aria-hidden="true">
        {[0.4, 0.8, 1.3, 1.8].map((v) => <span key={v} style={{ left: at(v) }}>{num(v, 1)}</span>)}
      </div>
      <Reading title={title}>{text}</Reading>
      <p className="mut" style={{ fontSize: 13 }}>Es la carga de los últimos 7 días dividida por el promedio de los últimos 28. Entre 0,8 y 1,3 es la zona segura.</p>
      {load.length > 1 && (
        <Section title="Esta semana contra tu promedio">
          <TrendLine label="Carga de las últimas 8 semanas" values={load.map((p) => p.acute)} second={load.map((p) => p.chronic)} labels={load.map((p) => shortDate(p.date))} color={color} format={(v) => num(v)} />
          <div className="leg"><span><i style={{ background: color }} />Últimos 7 días</span><span><i style={{ background: 'rgba(255,255,255,.55)' }} />Promedio de 28 días</span></div>
        </Section>
      )}
      <Section title="Km corridos">
        <PeriodChart metric="km" kind="bars" label="Km corridos" color="#0a84ff" format={km} />
      </Section>
    </>
  );
}

function WeekDetail({ week }: { week: TodayView['week'] }) {
  const totals = weekTotals(week);
  return (
    <>
      <Stats items={[['Corridas hechas', `${totals.done} de ${totals.planned}`], ['Corrido', km(totals.km)], ['Quedan', week.filter((d) => d.status === 'planned').length]]} />
      <Section title="Día por día">
        <Bars label="Km por día" values={week.map((d) => d.km)} labels={week.map((d) => weekdayShort(d.date))} tips={week.map((d) => shortDate(d.date))} color="#0a84ff" format={km} />
        {week.map((d) => (
          <Kv key={d.date} label={<>{weekdayShort(d.date)} {shortDate(d.date)}{d.kind && <span className="tag" style={{ marginLeft: 8 }}>{KIND_NAMES[d.kind]}</span>}</>}>
            {d.km > 0 ? km(d.km) : d.status ? STATUS_NAMES[d.status] : 'Libre'}
          </Kv>
        ))}
      </Section>
      <Section title="Km corridos">
        <PeriodChart metric="km" kind="bars" label="Km corridos" color="#0a84ff" format={km} />
      </Section>
    </>
  );
}

/** Analizar (with an optional note) or just talk; once analyzed, the verdict and its chat. */
function RunChat({ run }: { run: NonNullable<TodayView['lastRun']> }) {
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const open = useRunChat();
  const go = async (analyze?: { note: string }) => {
    setBusy(true);
    await open(run.id, analyze);
    setBusy(false);
  };
  if (run.analyzed) {
    return (
      <Section title="Análisis">
        {run.verdict && <div style={{ marginBottom: 10 }}>{run.verdict}</div>}
        <div className="btns"><button type="button" className="btn pri" onClick={() => void go()}>Ver análisis</button></div>
      </Section>
    );
  }
  return (
    <Section title="Análisis">
      <input className="input" value={note} maxLength={500} onChange={(e) => setNote(e.target.value)} aria-label="Aclaración (opcional)" placeholder="Aclaración opcional (ej.: iba con dolor de gemelo)" />
      <div className="btns" style={{ marginTop: 10 }}>
        <button type="button" className="btn pri" disabled={busy} onClick={() => void go({ note })}>{busy ? 'Analizando…' : 'Analizar'}</button>
        <button type="button" className="btn" disabled={busy} onClick={() => void go()}>Charlar sobre esto</button>
      </div>
    </Section>
  );
}

function LastRunDetail({ run }: { run: NonNullable<TodayView['lastRun']> }) {
  return (
    <>
      <div className="mut">{longDate(run.date)}</div>
      <div className="big num">{num(run.km, 2)}<small>km</small></div>
      <Stats items={[['Tiempo', clock(run.durationSec)], ['Ritmo', run.paceSecPerKm ? pace(run.paceSecPerKm) : '—'], ['FC media', run.avgHr ? `${whole(run.avgHr)} lpm` : '—']]} />
      <Section title="Esfuerzo">
        <Kv label="Carga de entrenamiento">{run.load === null ? '—' : whole(run.load)}</Kv>
        <Kv label="Efecto aeróbico">{run.aerobicTe === null ? '—' : `${num(run.aerobicTe, 1)} de 5`}</Kv>
        <Kv label="VDOT de esta corrida">{run.vdot === null ? '—' : num(run.vdot, 1)}</Kv>
      </Section>
      <RunChat run={run} />
    </>
  );
}

function RaceDetail({ race, vdot, today }: { race: GoalView; vdot: number | null; today: string }) {
  const days = daysUntil(today, race.date!);
  const gap = race.vdotNeeded !== null && vdot !== null ? race.vdotNeeded - vdot : null;
  return (
    <>
      <div className="big num">{days === 0 ? 'Hoy' : `${days} días`}</div>
      <div className="mut">{longDate(race.date!)}{days > 13 && ` · ${Math.floor(days / 7)} semanas`}</div>
      {race.vdotNeeded !== null && vdot !== null && (
        <div className="row" style={{ justifyContent: 'center', marginTop: 8 }}>
          <Gauge value={vdot} min={30} max={Math.max(60, Math.ceil(race.vdotNeeded / 5) * 5 + 5)} text={num(vdot, 1)} marks={[{ value: race.vdotNeeded, color: GOAL_COLORS[0]! }]} />
        </div>
      )}
      <Stats items={[
        ['Tu objetivo', race.targetSec ? clock(race.targetSec) : '—'],
        ['Hoy la correrías en', race.distanceM && vdot ? clock(raceTimeForVdot(race.distanceM, vdot)) : '—'],
        ['VDOT', gap === null ? '—' : gap > 0 ? `faltan ${num(gap, 1)} de VDOT` : 'ya llegaste'],
      ]} />
    </>
  );
}

function StepsDetail({ steps, history }: { steps: number | null; history: DayTrend[] }) {
  const past = present(history.slice(0, -1).map((d) => d.steps));
  const average = mean(past);
  return (
    <>
      <div className="big num">{steps === null ? '—' : num(steps)}<small>pasos</small></div>
      <Stats items={[['Promedio 2 semanas', average === null ? '—' : num(Math.round(average))], ['Mejor día', past.length ? num(Math.max(...past)) : '—'], ['Días de 10.000', past.filter((s) => s >= 10000).length]]} />
      {history.some((d) => d.steps !== null) && (
        <Section title="Cómo viene">
          <PeriodChart metric="steps" kind="bars" label="Pasos por día" color="#ffd60a" target={10000} format={(v) => `${num(Math.round(v))} pasos`} />
          <div className="leg"><span><i style={{ background: 'rgba(255,255,255,.4)' }} />10.000 pasos</span></div>
        </Section>
      )}
    </>
  );
}

/** Today first: the total, how it splits, and what each activity added; the last two weeks are context below. */
function CaloriesDetail({ calories, activities, history }: { calories: TodayView['calories']; activities: NonNullable<TodayView['caloriesByActivity']>; history: DayTrend[] }) {
  const today = history.at(-1);
  return (
    <>
      <div className="big num">{calories.burned === null ? '—' : whole(calories.burned)}<small>kcal</small></div>
      <div className="mut">Quemadas hoy hasta ahora</div>
      {today && <Stats items={[['En reposo', today.calories !== null && today.caloriesActive !== null ? whole(today.calories - today.caloriesActive) : '—'], ['Activas', today.caloriesActive === null ? '—' : whole(today.caloriesActive)]]} />}
      {activities.length > 0 && (
        <Section title="Actividades de hoy">
          <ul className="kcal-list" aria-label="Actividades de hoy">
            {activities.map((a, i) => <li key={i}><span>{a.name}</span><b className="num">{whole(a.kcal)} kcal</b></li>)}
          </ul>
        </Section>
      )}
      {history.some((d) => d.calories !== null) && (
        <Section title="Últimas 2 semanas">
          <Bars label="Calorías de las últimas 2 semanas" values={history.map((d) => d.calories ?? 0)} labels={history.map((d) => weekdayShort(d.date))} tips={history.map((d) => shortDate(d.date))} color="#ff9f0a" format={(v) => `${whole(v)} kcal`} />
        </Section>
      )}
    </>
  );
}

function WeightDetail({ weight }: { weight: TodayView['weight'] }) {
  const latest = weight.at(-1);
  if (!latest) return <p className="mut">Todavía no hay pesajes. Se cargan solos con el atajo de iPhone que manda tu peso.</p>;
  const month = kgChange(weight, 30);
  const kgs = weight.map((w) => w.kg);
  return (
    <>
      <div className="big num">{num(latest.kg, 1)}<small>kg</small></div>
      <div className="mut">Último pesaje: {longDate(latest.date)}</div>
      <Stats items={[['En 30 días', month === null ? '—' : signed(month, 'kg', 1)], ['Mínimo', `${num(Math.min(...kgs), 1)} kg`], ['Máximo', `${num(Math.max(...kgs), 1)} kg`]]} />
      <Section title="Cómo viene">
        <PeriodChart metric="weight" label="Peso" color="#5ac8fa" format={(v) => `${num(v, 1)} kg`} />
      </Section>
    </>
  );
}

const unavailable = (text: string) => <p className="mut">{text}</p>;

type Detail = { title: (d: TodayView) => string; render: (d: TodayView) => ReactNode };

export const TRAINING_DETAILS: Record<string, Detail> = {
  vdot: { title: () => 'Tu VDOT hoy', render: (d) => (d.widgets.vdot === null ? unavailable('Hace falta alguna corrida para calcular tu VDOT.') : <VdotDetail vdot={d.widgets.vdot} goals={d.goals} />) },
  load: { title: () => 'Tu carga de entrenamiento', render: (d) => <LoadDetail ratio={d.widgets.loadRatio} /> },
  week: { title: () => 'Tu semana', render: (d) => <WeekDetail week={d.week ?? []} /> },
  lastRun: { title: (d) => d.lastRun?.name ?? 'Última corrida', render: (d) => (d.lastRun ? <LastRunDetail run={d.lastRun} /> : unavailable('Todavía no hay corridas.')) },
  race: {
    title: (d) => nextRace(d.goals, d.date)?.label ?? 'Próxima carrera',
    render: (d) => {
      const race = nextRace(d.goals, d.date);
      return race ? <RaceDetail race={race} vdot={d.widgets.vdot} today={d.date} /> : unavailable('No tenés una carrera por delante. Agregala en Ajustes, Metas.');
    },
  },
  steps: { title: () => 'Pasos de hoy', render: (d) => <StepsDetail steps={d.widgets.steps ?? null} history={historyOf(d)} /> },
  calories: { title: () => 'Calorías de hoy', render: (d) => <CaloriesDetail calories={d.calories} activities={d.caloriesByActivity ?? []} history={historyOf(d)} /> },
  weight: { title: () => 'Tu peso', render: (d) => <WeightDetail weight={d.weight ?? []} /> },
};

