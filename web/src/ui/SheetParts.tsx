// Building blocks shared by the Today sheets.
import type { ReactNode } from 'react';
import type { DayTrend, TodayView } from '@panel/core';
import { num, shortDate } from '../lib/format';

export function Reading({ title, children }: { title: string; children: string }) {
  return (
    <div className="reading">
      <b>{title}</b>
      <p>{children}</p>
    </div>
  );
}

export function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="sheet-section">
      <div className="grphead"><span>{title}</span></div>
      {children}
    </div>
  );
}

export function Kv({ label, children }: { label: ReactNode; children: ReactNode }) {
  return <div className="kv"><span>{label}</span><b className="num">{children}</b></div>;
}

/** Three numbers side by side with their names underneath. */
export function Stats({ items }: { items: [string, ReactNode][] }) {
  return (
    <div className="stat3" style={{ marginTop: 6 }}>
      {items.map(([label, value]) => <div key={label}><div className="sv num">{value}</div><div className="sl">{label}</div></div>)}
    </div>
  );
}

export function signed(value: number, unit: string, decimals = 0): string {
  const rounded = Number(value.toFixed(decimals));
  if (rounded === 0) return 'igual';
  return `${rounded > 0 ? '+' : '−'}${num(Math.abs(rounded), decimals)} ${unit}`;
}

export const present = (values: (number | null)[]) => values.filter((v): v is number => v !== null);
export const mean = (values: number[]) => (values.length ? values.reduce((a, b) => a + b, 0) / values.length : null);

/** Old cached answers from before these fields existed come without them. */
export const historyOf = (d: TodayView): DayTrend[] => d.history ?? [];

export const dates = (history: DayTrend[]) => history.map((d) => shortDate(d.date));
