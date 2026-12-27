import { useEffect, useState, type ReactNode } from 'react';
import { FAST_MS, QUICK_MS } from '../lib/durations';

type Key = string | number;
type Row<T> = { key: Key; item: T; state: 'still' | 'entering' | 'leaving' };
type Props<T> = { items: T[]; id: (item: T) => Key; children: (item: T) => ReactNode };

/** The new list, with the rows that just left kept in their place so they can fold. */
function merge<T>(rows: Row<T>[], items: T[], id: (item: T) => Key): Row<T>[] {
  const old = new Map(rows.map((r) => [r.key, r]));
  const next = items.map<Row<T>>((item) => {
    const row = old.get(id(item));
    // One that comes back halfway just opens again from where it was.
    return { key: id(item), item, state: !row ? 'entering' : row.state === 'leaving' ? 'still' : row.state };
  });
  const kept = new Set(next.map((r) => r.key));
  rows.forEach((row, i) => {
    if (kept.has(row.key)) return;
    const previous = rows[i - 1];
    const at = previous ? next.findIndex((r) => r.key === previous.key) + 1 : 0;
    next.splice(at, 0, { ...row, state: 'leaving' });
  });
  return next;
}

const presentKeys = <T,>(rows: Row<T>[]) => rows.filter((r) => r.state !== 'leaving').map((r) => r.key).join('\n');

/** List rows that open when they arrive and fold when they go. The ones there from the start do not move. */
export function Rows<T>({ items, id, children }: Props<T>) {
  const [rows, setRows] = useState<Row<T>[]>(() => items.map((item) => ({ key: id(item), item, state: 'still' })));
  const wanted = items.map(id).join('\n');
  const current = presentKeys(rows) === wanted ? rows : merge(rows, items, id);
  if (current !== rows) setRows(current);

  const leaving = current.filter((r) => r.state === 'leaving').map((r) => r.key).join('\n');
  useEffect(() => {
    if (!leaving) return;
    const timer = setTimeout(() => setRows((all) => all.filter((r) => r.state !== 'leaving')), QUICK_MS + FAST_MS);
    return () => clearTimeout(timer);
  }, [leaving]);

  const latest = new Map(items.map((item) => [id(item), item]));
  return current.map(({ key, item, state }) => (
    <div key={key} className={state === 'still' ? 'row-slot' : `row-slot ${state}`} inert={state === 'leaving'}>
      <div className="row-clip">{children(latest.get(key) ?? item)}</div>
    </div>
  ));
}
