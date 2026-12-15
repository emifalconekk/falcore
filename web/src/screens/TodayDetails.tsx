// What each Today card shows when tapped: today's detail of that number. History lives in its tab.
import type { ReactNode } from 'react';
import { bodyBatteryLevel, hrvStatus, raceTimeForVdot, restingHrStatus, type GoalView, type SleepView, type TodayView } from '@panel/core';
import { useApi } from '../lib/api';
import { clock, hoursMinutes, num } from '../lib/format';
import { Gauge, RangeBar, Ring, StageBar } from '../ui/charts';
import { Pending } from '../ui/Screen';
import { GOAL_COLORS, SCORE_COLOR } from '../ui/colors';

type Widgets = TodayView['widgets'];

function Reading({ title, children }: { title: string; children: string }) {
  return (
    <div className="reading">
      <b>{title}</b>
      <p>{children}</p>
    </div>
  );
}

function SleepDetail() {
  const { data, error, reload } = useApi<SleepView>('/sleep');
  if (!data) return <Pending error={error} onRetry={reload} />;
  const n = data.lastNight;
  if (!n) return <p className="mut">Todavía no llegó la noche de hoy.</p>;
  return (
    <>
      <div className="row" style={{ gap: 16 }}>
        {n.score !== null && <Ring value={n.score} max={100} color={SCORE_COLOR(n.score)} size={84} label={String(n.score)} />}
        <div>
          {n.hours !== null && <div className="big num" style={{ fontSize: 30 }}>{hoursMinutes(n.hours)}</div>}
          {n.start && n.end && <div className="mut num">{n.start} → {n.end}</div>}
        </div>
      </div>
      {n.stages && (
        <>
          <StageBar {...n.stages} />
          <div className="leg">
            <span><i style={{ background: 'var(--deep)' }} />Profundo {hoursMinutes(n.stages.deep)}</span>
            <span><i style={{ background: 'var(--light)' }} />Ligero {hoursMinutes(n.stages.light)}</span>
            <span><i style={{ background: 'var(--rem)' }} />REM {hoursMinutes(n.stages.rem)}</span>
          </div>
        </>
      )}
      <div className="divider" />
      <div className="kv"><span>Plan: acostarte {data.schedule.bedtime}</span><b className="num">{n.start ? `te dormiste ${n.start}` : '—'}</b></div>
      <div className="kv"><span>Plan: despertador {data.schedule.wake}</span><b className="num">{n.end ? `te levantaste ${n.end}` : '—'}</b></div>
      <div className="kv"><span>HRV de la noche</span><b className="num">{n.hrv ?? '—'} ms</b></div>
      <div className="kv"><span>FC en reposo</span><b className="num">{n.restingHr ?? '—'} lpm</b></div>
    </>
  );
}

const HRV_READING = {
  balanced: ['Dentro de tu rango', 'Estás recuperado: el entrenamiento de hoy va como está planeado.'],
  low: ['Por debajo de tu rango', 'Puede ser cansancio, poco sueño o algo que se viene. Si hoy toca calidad, hablalo con el coach antes.'],
  high: ['Por encima de tu rango', 'Suele pasar después de descansar. Si te sentís bien, entrená normal.'],
} as const;

function HrvDetail({ w }: { w: Widgets }) {
  if (w.hrv === null) return <p className="mut">Garmin todavía no mandó la HRV de anoche.</p>;
  const [title, text] = w.hrvRange ? HRV_READING[hrvStatus(w.hrv, w.hrvRange)] : ['Sin rango todavía', 'Garmin arma tu rango con unas semanas de datos.'];
  return (
    <>
      <div className="big num">{w.hrv}<small>ms</small></div>
      {w.hrvRange && <RangeBar value={w.hrv} low={w.hrvRange[0]} high={w.hrvRange[1]} span={340} />}
      <Reading title={title}>{text}</Reading>
      <div className="kv"><span>Promedio de 7 días</span><b className="num">{w.hrvWeekly ?? '—'} ms</b></div>
      {w.hrvRange && <div className="kv"><span>Tu rango normal</span><b className="num">{w.hrvRange[0]}–{w.hrvRange[1]} ms</b></div>}
    </>
  );
}

const RESTING_HR_READING = {
  normal: ['En tu línea de base', 'Tu pulso en reposo está como siempre: nada que cambiar.'],
  elevated: ['Más alta que de costumbre', 'Cinco o más pulsaciones sobre tu promedio. Puede ser cansancio, calor o algo que se viene: si además dormiste mal, bajá la intensidad.'],
} as const;

function RestingHrDetail({ w }: { w: Widgets }) {
  if (w.restingHr === null) return <p className="mut">Garmin todavía no mandó la FC en reposo de hoy.</p>;
  const diff = w.restingHrBaseline === null ? null : Math.round(w.restingHr - w.restingHrBaseline);
  const [title, text] = w.restingHrBaseline === null ? ['Sin promedio todavía', 'Hace falta una semana de datos para compararla.'] : RESTING_HR_READING[restingHrStatus(w.restingHr, w.restingHrBaseline)];
  return (
    <>
      <div className="big num">{w.restingHr}<small>lpm</small></div>
      <Reading title={title}>{text}</Reading>
      <div className="kv"><span>Promedio de 7 días</span><b className="num">{w.restingHrBaseline === null ? '—' : `${Math.round(w.restingHrBaseline)} lpm`}</b></div>
      {diff !== null && <div className="kv"><span>Diferencia</span><b className="num">{diff > 0 ? '+' : ''}{diff} lpm</b></div>}
    </>
  );
}

const BATTERY_READING = {
  low: ['Baja', 'Tu cuerpo está pidiendo descanso: si hay corrida, que sea suave o movela.'],
  medium: ['Media', 'Alcanza para algo suave. Una sesión de calidad hoy te va a costar más.'],
  good: ['Buena', 'Podés hacer lo que está planeado.'],
  high: ['Alta', 'Buen día para la sesión exigente de la semana.'],
} as const;

function BatteryDetail({ w }: { w: Widgets }) {
  if (w.bodyBattery === null) return <p className="mut">Garmin todavía no mandó el Body Battery de hoy.</p>;
  const [title, text] = BATTERY_READING[bodyBatteryLevel(w.bodyBattery)];
  return (
    <>
      <div className="big num">{w.bodyBattery}<small>de 100</small></div>
      <div className="meter" aria-hidden="true"><i style={{ left: `${w.bodyBattery}%` }} /></div>
      <div className="meter-scale mut3 num" aria-hidden="true"><span>0</span><span>25</span><span>50</span><span>75</span><span>100</span></div>
      <Reading title={title}>{text}</Reading>
      <p className="mut3">Es el máximo que alcanzó hoy, después de cargar durante la noche.</p>
    </>
  );
}

const RACES = [{ m: 5000, label: '5K' }, { m: 10000, label: '10K' }, { m: 21097.5, label: '21K' }];

function VdotDetail({ vdot, goals }: { vdot: number; goals: GoalView[] }) {
  const races = goals.filter((g) => g.vdotNeeded !== null);
  const top = Math.max(60, ...races.map((g) => Math.ceil(g.vdotNeeded! / 5) * 5 + 5));
  return (
    <>
      <div className="row" style={{ justifyContent: 'center' }}>
        <Gauge value={vdot} min={30} max={top} text={num(vdot, 1)} marks={races.map((g, i) => ({ value: g.vdotNeeded!, color: GOAL_COLORS[i % 3]! }))} />
      </div>
      <div className="stat3" style={{ marginTop: 12 }}>
        {RACES.map((r) => <div key={r.label}><div className="sv num">{clock(raceTimeForVdot(r.m, vdot))}</div><div className="sl">{r.label} hoy</div></div>)}
      </div>
      {races.length > 0 && <div className="divider" />}
      {races.map((g, i) => {
        const gap = g.vdotNeeded! - vdot;
        return (
          <div className="kv" key={g.id}>
            <span><i className="dot" style={{ background: GOAL_COLORS[i % 3] }} />{g.label}</span>
            <b className="num">{gap > 0 ? `faltan ${num(gap, 1)}` : 'ya llegaste'}</b>
          </div>
        );
      })}
    </>
  );
}

export const TODAY_DETAILS = {
  sueno: { title: 'Sueño de anoche', render: () => <SleepDetail /> },
  hrv: { title: 'HRV de hoy', render: (d: TodayView) => <HrvDetail w={d.widgets} /> },
  fc: { title: 'FC en reposo de hoy', render: (d: TodayView) => <RestingHrDetail w={d.widgets} /> },
  battery: { title: 'Body Battery de hoy', render: (d: TodayView) => <BatteryDetail w={d.widgets} /> },
  vdot: { title: 'Tu VDOT hoy', render: (d: TodayView) => (d.widgets.vdot === null ? null : <VdotDetail vdot={d.widgets.vdot} goals={d.goals} />) },
} satisfies Record<string, { title: string; render: (d: TodayView) => ReactNode }>;

export type TodayDetail = keyof typeof TODAY_DETAILS;
