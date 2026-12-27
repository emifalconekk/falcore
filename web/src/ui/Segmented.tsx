import type { CSSProperties, ReactNode } from 'react';

type Option<T> = { value: T; label: ReactNode };
type Props<T> = { options: Option<T>[]; value: T; onChange: (value: T) => void; label: string; kind?: 'tab' | 'radio'; style?: CSSProperties };

/** iOS segmented control made of real buttons, so it works by touch, keyboard and screen reader. */
export function Segmented<T extends string | number>({ options, value, onChange, label, kind = 'tab', style }: Props<T>) {
  const chosen = Math.max(0, options.findIndex((o) => o.value === value));
  return (
    <div className="seg" role={kind === 'tab' ? 'tablist' : 'radiogroup'} aria-label={label} style={style}>
      {/* One pill that slides to the chosen option, so the change reads as movement. */}
      <span className="seg-pill" aria-hidden="true" style={{ width: `calc(${100 / options.length}% - 6px)`, transform: `translateX(calc(${chosen} * (100% + 6px)))` }} />
      {options.map((o) => {
        const on = o.value === value;
        return (
          <button key={o.value} type="button" role={kind} className={on ? 'on' : undefined}
            {...(kind === 'tab' ? { 'aria-selected': on } : { 'aria-checked': on })} onClick={() => onChange(o.value)}>
            {o.label}
          </button>
        );
      })}
    </div>
  );
}
