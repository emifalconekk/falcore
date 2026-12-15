// What each Today card opens: today's number read against your own last two weeks.
// The sheet opens with the reading; pulled up, it shows the charts behind it.
import type { ReactNode } from 'react';
import {
  averageSplit, bedtimeSpread, bodyBatteryLevel, hrvStatus, nightsInRange, restingHrStatus, weekChange,
  type DayTrend, type SleepView, type TodayView,
} from '@panel/core';
import { useApi } from '../lib/api';
import { hoursMinutes, shortDate, weekdayShort } from '../lib/format';
import { Bars, RangeBar, RangeBars, Ring, SleepWindows, StageBar, StageBars, TrendLine } from '../ui/charts';
import { SCORE_COLOR } from '../ui/colors';
import { Pending } from '../ui/Screen';
import { dates, historyOf, Kv, mean, present, Reading, Section, signed, Stats } from '../ui/SheetParts';
import { TRAINING_DETAILS } from './TrainingDetails';

type Widgets = TodayView['widgets'];
const GOOD_SLEEP = 80;

/** The day a value peaked or bottomed: its value and date. */
function extreme(history: DayTrend[], pick: (d: DayTrend) => number | null, best: 'max' | 'min') {
  const days = history.filter((d) => pick(d) !== null);
  if (!days.length) return null;
  const day = days.reduce((a, b) => ((best === 'max' ? pick(b)! > pick(a)! : pick(b)! < pick(a)!) ? b : a));
  return { value: pick(day)!, date: shortDate(day.date) };
}

/** "La más baja, 4 mar  ·  48 lpm" */
function ExtremeRow({ label, history, pick, best, unit }: { label: string; history: DayTrend[]; pick: (d: DayTrend) => number | null; best: 'max' | 'min'; unit: string }) {
  const e = extreme(history, pick, best);
  return e && <Kv label={`${label}, ${e.date}`}>{e.value} {unit}</Kv>;
}

function SleepDetail({ history }: { history: DayTrend[] }) {
  const { data, error, reload } = useApi<SleepView>('/sleep');
  if (!data) return <Pending error={error} onRetry={reload} />;
  const n = data.lastNight;
  const spread = bedtimeSpread(history.map((d) => d.bedtime));
  const hours = present(history.map((d) => d.sleepHours));
  const deep = mean(present(history.map((d) => d.deepHours)));
  const rem = mean(present(history.map((d) => d.remHours)));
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
          <Kv label={`Plan: acostarte ${data.schedule.bedtime}`}>{n.start ? `te dormiste ${n.start}` : '—'}</Kv>
          <Kv label={`Plan: despertador ${data.schedule.wake}`}>{n.end ? `te levantaste ${n.end}` : '—'}</Kv>
        </>
      ) : <p className="mut">Todavía no llegó la noche de hoy.</p>}
      {history.some((d) => d.sleepScore !== null) && (
        <Section title="Puntaje, últimas 2 semanas">
          <Bars label="Puntaje de las últimas 2 semanas" values={history.map((d) => d.sleepScore ?? 0)} labels={history.map((d) => weekdayShort(d.date))} color="#b26bff" />
          {hours.length > 0 && <Kv label="Horas por noche, promedio">{hoursMinutes(mean(hours)!)}</Kv>}
          {hours.length > 0 && <Kv label="Noches de 7 h o más">{hours.filter((h) => h >= 7).length} de {hours.length}</Kv>}
        </Section>
      )}
      {history.some((d) => d.deepHours !== null) && (
        <Section title="Fases noche por noche">
          <StageBars label="Fases de las últimas 2 semanas" labels={dates(history)}
            nights={history.map((d) => ({ deep: d.deepHours, light: d.lightHours, rem: d.remHours, awake: d.awakeHours }))} />
          <div className="leg">
            <span><i style={{ background: 'var(--deep)' }} />Profundo</span><span><i style={{ background: 'var(--light)' }} />Ligero</span>
            <span><i style={{ background: 'var(--rem)' }} />REM</span><span><i style={{ background: 'var(--awake)' }} />Despierto</span>
          </div>
          {deep !== null && <Kv label="Profundo por noche, promedio">{hoursMinutes(deep)}</Kv>}
          {rem !== null && <Kv label="REM por noche, promedio">{hoursMinutes(rem)}</Kv>}
        </Section>
      )}
      {history.some((d) => d.bedtime && d.wake) && (
        <Section title="Horarios">
          <SleepWindows label="Horarios de las últimas 2 semanas" labels={dates(history)} planBed={data.schedule.bedtime} planWake={data.schedule.wake}
            nights={history.map((d) => ({ bed: d.bedtime, wake: d.wake }))} />
          <div className="leg"><span><i style={{ background: 'rgba(255,255,255,.4)' }} />Tu plan</span></div>
          {spread && <Kv label="Te dormiste entre">{spread.earliest} a {spread.latest}</Kv>}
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
      <Stats items={[['Noches en tu rango', inRange.nights ? `${inRange.inRange} de ${inRange.nights}` : '—'], ['Contra la semana pasada', change === null ? '—' : signed(change, 'ms')], ['Promedio de 7 días', `${w.hrvWeekly ?? '—'} ms`]]} />
      <Section title="Últimas 2 semanas">
        <TrendLine label="HRV de las últimas 2 semanas" values={history.map((d) => d.hrv)} labels={dates(history)} color="#30d158"
          band={history.map((d) => ({ low: d.hrvLow, high: d.hrvHigh }))} second={history.map((d) => d.hrvWeekly)} format={(v) => `${Math.round(v)} ms`} />
        <div className="leg">
          <span><i style={{ background: 'rgba(48,209,88,.35)' }} />Tu rango normal</span>
          <span><i style={{ background: 'rgba(255,255,255,.55)' }} />Promedio de 7 días</span>
        </div>
        <ExtremeRow label="Mejor noche" history={history} pick={(d) => d.hrv} best="max" unit="ms" />
        <ExtremeRow label="Noche más baja" history={history} pick={(d) => d.hrv} best="min" unit="ms" />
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
  const change = weekChange(values);
  const high = w.restingHrBaseline === null ? null : present(values).filter((v) => restingHrStatus(v, w.restingHrBaseline!) === 'elevated').length;
  return (
    <>
      <div className="big num">{w.restingHr}<small>lpm</small></div>
      <Reading title={title}>{text}</Reading>
      <Stats items={[['Promedio de 7 días', w.restingHrBaseline === null ? '—' : `${Math.round(w.restingHrBaseline)} lpm`], ['Contra la semana pasada', change === null ? '—' : signed(change, 'lpm')], ['Días altos en 2 semanas', high ?? '—']]} />
      <Section title="Últimas 2 semanas">
        <TrendLine label="FC en reposo de las últimas 2 semanas" values={values} labels={dates(history)} color="#ff6fa8" baseline={w.restingHrBaseline} format={(v) => `${Math.round(v)} lpm`} />
        <div className="leg"><span><i style={{ background: 'rgba(255,255,255,.4)' }} />Promedio de 7 días</span></div>
        <ExtremeRow label="La más baja" history={history} pick={(d) => d.restingHr} best="min" unit="lpm" />
        <ExtremeRow label="La más alta" history={history} pick={(d) => d.restingHr} best="max" unit="lpm" />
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

const plus = (v: number | null) => (v === null ? '—' : `+${Math.round(v)}`);

function BatteryDetail({ w, history }: { w: Widgets; history: DayTrend[] }) {
  if (w.bodyBattery === null) return <p className="mut">Garmin todavía no mandó el Body Battery de hoy.</p>;
  const [title, text] = BATTERY_READING[bodyBatteryLevel(w.bodyBattery)];
  const today = history.at(-1);
  const bySleep = averageSplit(history.map((d) => ({ key: d.sleepScore, value: d.batteryCharged })), GOOD_SLEEP);
  return (
    <>
      <div className="big num">{w.bodyBattery}<small>de 100</small></div>
      <div className="meter" aria-hidden="true"><i style={{ left: `${w.bodyBattery}%` }} /></div>
      <div className="meter-scale mut3 num" aria-hidden="true"><span>0</span><span>25</span><span>50</span><span>75</span><span>100</span></div>
      <Reading title={title}>{text}</Reading>
      {today && <Stats items={[['Cargó a la noche', plus(today.batteryCharged)], ['Máximo', today.batteryHigh ?? '—'], ['Más bajo', today.batteryLow ?? '—']]} />}
      <Section title="De mínimo a máximo, cada día">
        <RangeBars label="Body Battery de las últimas 2 semanas" lows={history.map((d) => d.batteryLow)} highs={history.map((d) => d.batteryHigh)} labels={dates(history)} color="#64d2ff" />
      </Section>
      {history.some((d) => d.batteryCharged !== null) && (
        <Section title="Cuánto cargás según cómo dormís">
          <Bars label="Carga de cada noche" values={history.map((d) => d.batteryCharged ?? 0)} labels={history.map((d) => weekdayShort(d.date))} color="#64d2ff" />
          {bySleep.aboveCount > 0 && <Kv label={`Después de dormir bien (${GOOD_SLEEP} o más)`}>{plus(bySleep.above)}</Kv>}
          {bySleep.belowCount > 0 && <Kv label="Después de dormir peor">{plus(bySleep.below)}</Kv>}
        </Section>
      )}
    </>
  );
}

type Detail = { title: (d: TodayView) => string; render: (d: TodayView) => ReactNode };

export const TODAY_DETAILS: Record<string, Detail> = {
  sueno: { title: () => 'Sueño de anoche', render: (d) => <SleepDetail history={historyOf(d)} /> },
  hrv: { title: () => 'HRV de hoy', render: (d) => <HrvDetail w={d.widgets} history={historyOf(d)} /> },
  fc: { title: () => 'FC en reposo de hoy', render: (d) => <RestingHrDetail w={d.widgets} history={historyOf(d)} /> },
  battery: { title: () => 'Body Battery de hoy', render: (d) => <BatteryDetail w={d.widgets} history={historyOf(d)} /> },
  ...TRAINING_DETAILS,
};

