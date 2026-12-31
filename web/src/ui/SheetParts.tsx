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

const VALUE_AND_UNIT = /^([+−-]?[\d.,:]+)\s?(de \d+|[^\d\s.,:]\D*)$/;

/** "30 min" reads as a big 30 with a small min, "2 de 3" as a big 2; a value with no number at the front reads as text. */
function statValue(value: ReactNode): { shown: ReactNode; words: boolean } {
  if (typeof value !== 'string') return { shown: value, words: false };
  const [, number] = VALUE_AND_UNIT.exec(value) ?? [];
  // The space goes only where the text had one: "6:00/km" stays together.
  if (number) return { shown: <>{number}<small>{value.slice(number.length)}</small></>, words: false };
  return { shown: value, words: value.length > 5 && !/^[+−-]?\d/.test(value) };
}

/** Three numbers side by side, each under its name. */
export function Stats({ items }: { items: [ReactNode, ReactNode][] }) {
  return (
    <div className="stat3">
      {items.map(([label, value], i) => {
        const { shown, words } = statValue(value);
        return <div key={i}><div className={words ? 'sv words' : 'sv'}>{shown}</div><div className="sl">{label}</div></div>;
      })}
    </div>
  );
}

export function signed(value: number, unit: string, decimals = 0): string {
  const rounded = Number(value.toFixed(decimals));
  if (rounded === 0) return 'igual';
  return `${rounded > 0 ? '+' : '−'}${num(Math.abs(rounded), decimals)} ${unit}`;
}

export const present = (values: (number | null)[]) => values.filter((v): v is number => v !== null);

/** Old cached answers from before these fields existed come without them. */
export const historyOf = (d: TodayView): DayTrend[] => d.history ?? [];

export const dates = (history: DayTrend[]) => history.map((d) => shortDate(d.date));
