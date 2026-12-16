// A metric's chart with its own period picker: a week or a month day by day, a year or the whole history week by week.
import { useState } from 'react';
import type { Period, SeriesMetric, SeriesPoint, SeriesView } from '@panel/core';
import { useApi } from '../lib/api';
import { shortDate } from '../lib/format';
import { Bars, TrendLine } from './charts';
import { Pending } from './Screen';
import { Segmented } from './Segmented';

const PERIODS: { value: Period; label: string }[] = [
  { value: 'week', label: 'Semana' },
  { value: 'month', label: 'Mes' },
  { value: 'year', label: 'Año' },
  { value: 'all', label: 'Histórico' },
];

/** What the chart's name says it covers, for screen readers: "HRV del último mes". */
const COVERS: Record<Period, string> = { week: 'de la última semana', month: 'del último mes', year: 'del último año', all: 'de todo el historial' };

const isWeekly = (period: Period) => period === 'year' || period === 'all';

/** "4 mar" for a day, "sem. 4 mar" for a week; the year only when it is not the last point's. */
function pointName(date: string, weekly: boolean, lastYear: string): string {
  const year = date.slice(0, 4) === lastYear ? '' : ` ${date.slice(0, 4)}`;
  return `${weekly ? 'sem. ' : ''}${shortDate(date)}${year}`;
}

type Props = {
  metric: SeriesMetric; label: string; color: string; format: (v: number) => string;
  kind?: 'line' | 'bars'; baseline?: number | null; target?: number;
};

function Chart({ points, period, label, color, format, kind, baseline, target }: Omit<Props, 'metric'> & { points: SeriesPoint[]; period: Period }) {
  const lastYear = points.at(-1)?.date.slice(0, 4) ?? '';
  const names = points.map((p) => pointName(p.date, isWeekly(period), lastYear));
  const name = `${label} ${COVERS[period]}`;
  if (kind === 'bars') {
    return <Bars label={name} values={points.map((p) => p.value ?? 0)} labels={points.map((p) => shortDate(p.date))} tips={names} color={color} format={format} target={target} />;
  }
  if (points.filter((p) => p.value !== null).length < 2) return <p className="mut3">Sin datos suficientes en este período.</p>;
  const hasBand = points.every((p) => p.low !== null && p.high !== null);
  return (
    <TrendLine label={name} values={points.map((p) => p.value)} labels={names} color={color} format={format} baseline={baseline}
      band={hasBand ? points.map((p) => ({ low: p.low, high: p.high })) : undefined} />
  );
}

export function PeriodChart({ metric, ...chart }: Props) {
  const [period, setPeriod] = useState<Period>('month');
  const { data, error, reload } = useApi<SeriesView>(`/series?metric=${metric}&period=${period}`);
  return (
    <>
      <Segmented label="Período" kind="radio" value={period} onChange={setPeriod} options={PERIODS} style={{ marginTop: 8 }} />
      {/* The answer for the period just picked, not the one before it still on screen. */}
      {data?.period === period ? <Chart points={data.points} period={period} {...chart} /> : <Pending error={error} onRetry={reload} />}
    </>
  );
}
