// What each Today card opens: today's number read against your own last two weeks.
// The card shows the number; the sheet shows what it means and where it is going.
import type { ReactNode } from 'react';
import {
  bedtimeSpread, bodyBatteryLevel, hrvStatus, nightsInRange, raceTimeForVdot, restingHrStatus, weekChange,
  type DayTrend, type GoalView, type SleepView, type TodayView,
} from '@panel/core';
import { useApi } from '../lib/api';
import { clock, hoursMinutes, num, shortDate, weekdayShort } from '../lib/format';
import { Bars, Gauge, RangeBar, RangeBars, Ring, StageBar, TrendLine } from '../ui/charts';
import { GOAL_COLORS, SCORE_COLOR } from '../ui/colors';
import { Pending } from '../ui/Screen';

type Widgets = TodayView['widgets'];

function Reading({ title, children }: { title: string; children: string }) {
  return (
    <div className="reading">
      <b>{title}</b>
      <p>{children}</p>
    </div>
  );
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="sheet-section">
      <div className="grphead"><span>{title}</span></div>
      {children}
    </div>
  );
}

function signed(value: number, unit: string, decimals = 0): string {
  const rounded = Number(value.toFixed(decimals));
  if (rounded === 0) return `igual`;
  return `${rounded > 0 ? '+' : '−'}${num(Math.abs(rounded), decimals)} ${unit}`;
}

/** Old cached answers from before the history existed come without it. */
const historyOf = (d: TodayView): DayTrend[] => d.history ?? [];

const dates = (history: DayTrend[]) => history.map((d) => shortDate(d.date));

function SleepDetail({ history }: { history: DayTrend[] }) {
  const { data, error, reload } = useApi<SleepView>('/sleep');
  if (!data) return <Pending error={error} onRetry={reload} />;
  const n = data.lastNight;
  const spread = bedtimeSpread(history.map((d) => d.bedtime));
  const hours = history.map((d) => d.sleepHours).filter((h): h is number => h !== null);
  return (
    <>
      {n ? (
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
        </>
      ) : <p className="mut">Todavía no llegó la noche de hoy.</p>}
      {history.some((d) => d.sleepScore !== null) && (
        <Section title="Últimas 2 semanas">
          <Bars values={history.map((d) => d.sleepScore ?? 0)} labels={history.map((d) => weekdayShort(d.date))} color="#b26bff" />
          {hours.length > 0 && <div className="kv"><span>Horas por noche, promedio</span><b className="num">{hoursMinutes(hours.reduce((a, b) => a + b, 0) / hours.length)}</b></div>}
          {spread && <div className="kv"><span>Te dormiste entre</span><b className="num">{spread.earliest} a {spread.latest}</b></div>}
        </Section>
      )}
    </>
  );
}

const HRV_READING = {
  balanced: ['Dentro de tu rango', 'Estás recuperado: el entrenamiento de hoy va como está planeado.'],
  low: ['Por debajo de tu rango', 'Puede ser cansancio, poco sueño o algo que se viene. Si hoy toca calidad, hablalo con el coach antes.'],
  high: ['Por encima de tu rango', 'Suele pasar después de descansar. Si te sentís bien, entrená normal.'],
} as const;

function HrvDetail({ w, history }: { w: Widgets; history: DayTrend[] }) {
  if (w.hrv === null) return <p className="mut">Garmin todavía no mandó la HRV de anoche.</p>;
  const [title, text] = w.hrvRange ? HRV_READING[hrvStatus(w.hrv, w.hrvRange)] : ['Sin rango todavía', 'Garmin arma tu rango con unas semanas de datos.'];
  const inRange = nightsInRange(history.map((d) => ({ value: d.hrv, low: d.hrvLow, high: d.hrvHigh })));
  const change = weekChange(history.map((d) => d.hrv));
  return (
    <>
      <div className="big num">{w.hrv}<small>ms</small></div>
      {w.hrvRange && <RangeBar value={w.hrv} low={w.hrvRange[0]} high={w.hrvRange[1]} span={340} />}
      <Reading title={title}>{text}</Reading>
      <Section title="Últimas 2 semanas">
        <TrendLine label="HRV de las últimas 2 semanas" values={history.map((d) => d.hrv)} labels={dates(history)} color="#30d158"
          band={history.map((d) => ({ low: d.hrvLow, high: d.hrvHigh }))} format={(v) => `${Math.round(v)} ms`} />
        <div className="leg"><span><i style={{ background: 'rgba(48,209,88,.35)' }} />Tu rango normal</span></div>
        {inRange.nights > 0 && <div className="kv"><span>Noches en tu rango</span><b className="num">{inRange.inRange} de {inRange.nights}</b></div>}
        {change !== null && <div className="kv"><span>Esta semana contra la anterior</span><b className="num">{signed(change, 'ms')}</b></div>}
        <div className="kv"><span>Promedio de 7 días</span><b className="num">{w.hrvWeekly ?? '—'} ms</b></div>
      </Section>
    </>
  );
}

const RESTING_HR_READING = {
  normal: ['En tu línea de base', 'Tu pulso en reposo está como siempre: nada que cambiar.'],
  elevated: ['Más alta que de costumbre', 'Cinco o más pulsaciones sobre tu promedio. Puede ser cansancio, calor o algo que se viene: si además dormiste mal, bajá la intensidad.'],
} as const;

function RestingHrDetail({ w, history }: { w: Widgets; history: DayTrend[] }) {
  if (w.restingHr === null) return <p className="mut">Garmin todavía no mandó la FC en reposo de hoy.</p>;
  const [title, text] = w.restingHrBaseline === null ? ['Sin promedio todavía', 'Hace falta una semana de datos para compararla.'] : RESTING_HR_READING[restingHrStatus(w.restingHr, w.restingHrBaseline)];
  const values = history.map((d) => d.restingHr);
  const present = values.filter((v): v is number => v !== null);
  const change = weekChange(values);
  return (
    <>
      <div className="big num">{w.restingHr}<small>lpm</small></div>
      <Reading title={title}>{text}</Reading>
      <Section title="Últimas 2 semanas">
        <TrendLine label="FC en reposo de las últimas 2 semanas" values={values} labels={dates(history)} color="#ff6fa8" baseline={w.restingHrBaseline} format={(v) => `${Math.round(v)} lpm`} />
        <div className="leg"><span><i style={{ background: 'rgba(255,255,255,.4)' }} />Promedio de 7 días{w.restingHrBaseline !== null && `: ${Math.round(w.restingHrBaseline)} lpm`}</span></div>
        {present.length > 0 && <div className="kv"><span>La más baja</span><b className="num">{Math.min(...present)} lpm</b></div>}
        {change !== null && <div className="kv"><span>Esta semana contra la anterior</span><b className="num">{signed(change, 'lpm')}</b></div>}
      </Section>
    </>
  );
}

const BATTERY_READING = {
  low: ['Baja', 'Tu cuerpo está pidiendo descanso: si hay corrida, que sea suave o movela.'],
  medium: ['Media', 'Alcanza para algo suave. Una sesión de calidad hoy te va a costar más.'],
  good: ['Buena', 'Podés hacer lo que está planeado.'],
  high: ['Alta', 'Buen día para la sesión exigente de la semana.'],
} as const;

function BatteryDetail({ w, history }: { w: Widgets; history: DayTrend[] }) {
  if (w.bodyBattery === null) return <p className="mut">Garmin todavía no mandó el Body Battery de hoy.</p>;
  const [title, text] = BATTERY_READING[bodyBatteryLevel(w.bodyBattery)];
  const today = history.at(-1);
  return (
    <>
      <div className="big num">{w.bodyBattery}<small>de 100</small></div>
      <div className="meter" aria-hidden="true"><i style={{ left: `${w.bodyBattery}%` }} /></div>
      <div className="meter-scale mut3 num" aria-hidden="true"><span>0</span><span>25</span><span>50</span><span>75</span><span>100</span></div>
      <Reading title={title}>{text}</Reading>
      {today && (
        <div className="stat3" style={{ marginTop: 6 }}>
          <div><div className="sv num">{today.batteryCharged === null ? '—' : `+${today.batteryCharged}`}</div><div className="sl">Cargó a la noche</div></div>
          <div><div className="sv num">{today.batteryHigh ?? '—'}</div><div className="sl">Máximo</div></div>
          <div><div className="sv num">{today.batteryLow ?? '—'}</div><div className="sl">Más bajo</div></div>
        </div>
      )}
      <Section title="Últimas 2 semanas, de mínimo a máximo">
        <RangeBars label="Body Battery de las últimas 2 semanas" lows={history.map((d) => d.batteryLow)} highs={history.map((d) => d.batteryHigh)} labels={dates(history)} color="#64d2ff" />
      </Section>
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
      <Section title="Lo que podrías correr hoy">
        <div className="stat3">
          {RACES.map((r) => <div key={r.label}><div className="sv num">{clock(raceTimeForVdot(r.m, vdot))}</div><div className="sl">{r.label}</div></div>)}
        </div>
      </Section>
      {races.length > 0 && (
        <Section title="Tus metas">
          {races.map((g, i) => {
            const gap = g.vdotNeeded! - vdot;
            return (
              <div className="kv" key={g.id}>
                <span><i className="dot" style={{ background: GOAL_COLORS[i % 3] }} />{g.label}</span>
                <b className="num">{gap > 0 ? `faltan ${num(gap, 1)} de VDOT` : 'ya llegaste'}</b>
              </div>
            );
          })}
        </Section>
      )}
    </>
  );
}

export const TODAY_DETAILS = {
  sueno: { title: 'Sueño de anoche', render: (d: TodayView) => <SleepDetail history={historyOf(d)} /> },
  hrv: { title: 'HRV de hoy', render: (d: TodayView) => <HrvDetail w={d.widgets} history={historyOf(d)} /> },
  fc: { title: 'FC en reposo de hoy', render: (d: TodayView) => <RestingHrDetail w={d.widgets} history={historyOf(d)} /> },
  battery: { title: 'Body Battery de hoy', render: (d: TodayView) => <BatteryDetail w={d.widgets} history={historyOf(d)} /> },
  vdot: { title: 'Tu VDOT hoy', render: (d: TodayView) => (d.widgets.vdot === null ? null : <VdotDetail vdot={d.widgets.vdot} goals={d.goals} />) },
} satisfies Record<string, { title: string; render: (d: TodayView) => ReactNode }>;

export type TodayDetail = keyof typeof TODAY_DETAILS;
