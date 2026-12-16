// The Sleep tab's sheets: one night in detail, and how the last weeks went.
import type { NightView, SleepView } from '@panel/core';
import { dayAndDate, hoursMinutes, shortDate, weekdayShort, whole } from '../lib/format';
import { Hypnogram, Ring, SleepWindows, StageBar, TrendLine } from '../ui/charts';
import { SCORE_COLOR } from '../ui/colors';
import { PeriodChart } from '../ui/PeriodChart';
import { Kv, Section } from '../ui/SheetParts';

type Range = { low: number; high: number } | null;

function againstRange(value: number | null, range: Range, unit: string): string {
  if (value === null) return '—';
  if (!range) return `${whole(value)} ${unit}`;
  const where = value > range.high ? 'arriba de tu rango' : value < range.low ? 'abajo de tu rango' : 'dentro de tu rango';
  return `${whole(value)} ${unit} · rango ${whole(range.low)}–${whole(range.high)} · ${where}`;
}

export function NightSheet({ n, ranges }: { n: NightView; ranges: SleepView['ranges'] }) {
  return (
    <>
      <div className="row" style={{ gap: 16 }}>
        {n.score !== null && <Ring value={n.score} max={100} color={SCORE_COLOR(n.score)} size={84} label={whole(n.score)} />}
        <div>
          {n.hours !== null && <div className="big num" style={{ fontSize: 30 }}>{hoursMinutes(n.hours)}</div>}
          {n.start && n.end && <div className="mut num">{n.start} → {n.end}</div>}
        </div>
      </div>
      {n.levels?.length ? (
        <Section title="Fases hora por hora">
          <Hypnogram label="Fases hora por hora" levels={n.levels} />
          <div className="leg">
            <span><i style={{ background: 'var(--awake)' }} />Despierto</span><span><i style={{ background: 'var(--rem)' }} />REM</span>
            <span><i style={{ background: 'var(--light)' }} />Ligero</span><span><i style={{ background: 'var(--deep)' }} />Profundo</span>
          </div>
        </Section>
      ) : n.stages && <Section title="Fases"><StageBar {...n.stages} /></Section>}
      <Section title="Cómo te recuperaste">
        <Kv label="HRV">{againstRange(n.hrv, ranges.hrv, 'ms')}</Kv>
        <Kv label="FC en reposo">{againstRange(n.restingHr, ranges.restingHr, 'lpm')}</Kv>
        <Kv label="Body Battery recargado">{n.bodyBatteryCharged === null ? '—' : `+${whole(n.bodyBatteryCharged)}`}</Kv>
        <Kv label="Despertares">{n.awakeCount === null ? '—' : `${whole(n.awakeCount)} ${n.awakeCount === 1 ? 'vez' : 'veces'}`}</Kv>
      </Section>
    </>
  );
}

export function TrendSheet({ data }: { data: SleepView }) {
  const month = data.month;
  return (
    <>
      <Section title="Puntaje">
        <PeriodChart metric="sleepScore" kind="bars" label="Puntaje de sueño" color="#b26bff" format={(v) => String(Math.round(v))} />
      </Section>
      {month.some((n) => n.hours !== null) && (
        <Section title="Horas">
          <TrendLine label="Horas por noche" values={month.map((n) => n.hours)} labels={month.map((n) => shortDate(n.date))} baseline={7} color="#5e5ce6" format={hoursMinutes} />
        </Section>
      )}
      {month.some((n) => n.start && n.end) && (
        <Section title="Horario">
          <SleepWindows label="Horarios del último mes" labels={month.map((n) => weekdayShort(n.date))} tips={month.map((n) => dayAndDate(n.date))} nights={month.map((n) => ({ bed: n.start, wake: n.end }))} />
        </Section>
      )}
      <Section title="Regularidad">
        <Kv label="Te dormís, en promedio, a">{data.regularity === null ? '—' : `±${whole(data.regularity)} min de tu hora de siempre`}</Kv>
        <p className="mut3">Cuanto más chico, más parejo tu horario. Lo que buscabas con un horario fijo ahora lo marcan las metas de sueño.</p>
      </Section>
    </>
  );
}
