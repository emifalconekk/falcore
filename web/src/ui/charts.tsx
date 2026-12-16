// Small SVG charts in the mocks' style. Each one only draws; numbers come from the API.
import { useId } from 'react';
import { num } from '../lib/format';

export function Ring({ value, max, color, size = 64, label }: { value: number; max: number; color: string; size?: number; label?: string }) {
  const r = 36;
  const circumference = 2 * Math.PI * r;
  const filled = Math.max(0, Math.min(1, value / max)) * circumference;
  return (
    <svg viewBox="0 0 84 84" style={{ width: size }} role="img" aria-label={label}>
      <circle cx="42" cy="42" r={r} fill="none" stroke="rgba(255,255,255,.1)" strokeWidth="8" />
      <circle className="fill" cx="42" cy="42" r={r} fill="none" stroke={color} strokeWidth="8" strokeLinecap="round" strokeDasharray={`${filled} ${circumference}`} transform="rotate(-90 42 42)" />
      {label && <text x="42" y="49" textAnchor="middle" fontSize="22" fontWeight="800" fill="#fff">{label}</text>}
    </svg>
  );
}

/** Half-circle gauge from `min` to `max` with optional marks (e.g. the VDOT each goal needs). */
export function Gauge({ value, min, max, marks = [], text }: { value: number; min: number; max: number; marks?: { value: number; color: string }[]; text: string }) {
  const id = useId();
  const angle = (v: number) => Math.PI * (1 - Math.max(0, Math.min(1, (v - min) / (max - min))));
  const point = (v: number, r: number) => [150 + r * Math.cos(angle(v)), 150 - r * Math.sin(angle(v))] as const;
  const [ex, ey] = point(value, 110);
  return (
    <svg viewBox="0 0 300 170" style={{ width: '58%' }} role="img" aria-label={`${text} de ${min} a ${max}`}>
      <defs>
        <linearGradient id={id} x1="0" x2="1"><stop offset="0" stopColor="#0a84ff" /><stop offset="1" stopColor="#64d2ff" /></linearGradient>
      </defs>
      <path d="M40 150 A110 110 0 0 1 260 150" fill="none" stroke="rgba(255,255,255,.1)" strokeWidth="18" strokeLinecap="round" />
      <path className="draw" pathLength={100} d={`M40 150 A110 110 0 0 1 ${ex.toFixed(1)} ${ey.toFixed(1)}`} fill="none" stroke={`url(#${id})`} strokeWidth="18" strokeLinecap="round" />
      {marks.map((m) => {
        const [x1, y1] = point(m.value, 92);
        const [x2, y2] = point(m.value, 128);
        return <line key={m.value} x1={x1} y1={y1} x2={x2} y2={y2} stroke={m.color} strokeWidth="3.5" strokeLinecap="round" />;
      })}
      <text x="150" y="128" textAnchor="middle" fontSize="50" fontWeight="800" fill="#fff" className="num">{text}</text>
      <text x="40" y="168" textAnchor="middle" fontSize="12" fill="rgba(235,235,245,.45)">{min}</text>
      <text x="260" y="168" textAnchor="middle" fontSize="12" fill="rgba(235,235,245,.45)">{max}</text>
    </svg>
  );
}

/** A value inside a band (HRV balanced range). `span` is the drawing width, so a wide card keeps the same marks size. */
export function RangeBar({ value, low, high, color = '#30d158', span = 140 }: { value: number; low: number; high: number; color?: string; span?: number }) {
  const lo = Math.min(low, value) - 10;
  const hi = Math.max(high, value) + 10;
  const x = (v: number) => ((v - lo) / (hi - lo)) * span;
  return (
    <svg viewBox={`0 0 ${span} 34`} style={{ width: '100%', marginTop: 10 }} aria-hidden="true">
      <rect x="0" y="12" width={span} height="8" rx="4" fill="rgba(255,255,255,.08)" />
      <rect x={x(low)} y="12" width={x(high) - x(low)} height="8" rx="4" fill="rgba(48,209,88,.45)" />
      <circle cx={x(value)} cy="16" r="6" fill="#fff" stroke={color} strokeWidth="2.5" />
      <text x={x(low)} y="32" fontSize="9" fill="rgba(235,235,245,.45)">{low}</text>
      <text x={x(high)} y="32" fontSize="9" fill="rgba(235,235,245,.45)" textAnchor="end">{high}</text>
    </svg>
  );
}

export function Sparkline({ values, color, baseline, height = 34 }: { values: number[]; color: string; baseline?: number; height?: number }) {
  if (values.length < 2) return null;
  const min = Math.min(...values, baseline ?? Infinity);
  const max = Math.max(...values, baseline ?? -Infinity);
  const y = (v: number) => (max === min ? height / 2 : height - 4 - ((v - min) / (max - min)) * (height - 8));
  const step = 136 / (values.length - 1);
  const points = values.map((v, i) => `${(4 + i * step).toFixed(1)},${y(v).toFixed(1)}`).join(' ');
  return (
    <svg viewBox={`0 0 140 ${height}`} style={{ width: '100%', marginTop: 10 }} aria-hidden="true">
      {baseline !== undefined && <line x1="0" y1={y(baseline)} x2="140" y2={y(baseline)} stroke="rgba(255,255,255,.12)" strokeDasharray="3 3" />}
      <polyline points={points} fill="none" stroke={color} strokeWidth="2" />
      <circle cx={4 + (values.length - 1) * step} cy={y(values.at(-1)!)} r="3.5" fill={color} />
    </svg>
  );
}

export function StageBar({ deep, light, rem, awake }: { deep: number; light: number; rem: number; awake: number }) {
  const total = deep + light + rem + awake || 1;
  const part = (v: number, color: string) => <i style={{ width: `${(v / total) * 100}%`, background: color }} />;
  return (
    <div style={{ display: 'flex', height: 6, borderRadius: 3, overflow: 'hidden', marginTop: 12 }} aria-hidden="true">
      {part(deep, 'var(--deep)')}
      {part(light, 'var(--light)')}
      {part(rem, 'var(--rem)')}
      {part(awake, 'var(--awake)')}
    </div>
  );
}

/** Vertical bars, one per item, with an optional highlighted last bar. */
export function Bars({ values, labels, color, unit = '', label, target }: { values: number[]; labels: string[]; color: string; unit?: string; label?: string; target?: number | null }) {
  const max = Math.max(...values, target ?? 0, 1);
  const w = 300 / values.length;
  const points = values.map((v, i) => `${labels[i]}: ${Math.round(v)}${unit}`).join(', ');
  return (
    <svg viewBox="0 0 300 120" style={{ width: '100%', marginTop: 8 }} role="img" aria-label={label ? `${label}. ${points}` : points}>
      {target !== undefined && target !== null && <line x1="0" x2="300" y1={100 - (target / max) * 90} y2={100 - (target / max) * 90} stroke="rgba(255,255,255,.4)" strokeDasharray="3 4" />}
      {values.map((v, i) => {
        const h = (v / max) * 90;
        return (
          <g key={i}>
            <rect className="grow" style={{ animationDelay: `${i * 30}ms` }} x={i * w + 3} y={100 - h} width={w - 6} height={Math.max(h, 1)} rx="3" fill={color} opacity={i === values.length - 1 ? 1 : 0.55} />
            <text x={i * w + w / 2} y="116" textAnchor="middle" fontSize="9" fill="rgba(235,235,245,.45)">{labels[i]}</text>
          </g>
        );
      })}
    </svg>
  );
}

/** Line chart with a value per point; `invert` puts lower values higher (paces). */
export function Line({ values, labels, color, invert = false, format }: { values: number[]; labels: string[]; color: string; invert?: boolean; format: (v: number) => string }) {
  if (values.length === 0) return null;
  const min = Math.min(...values);
  const max = Math.max(...values);
  const y = (v: number) => {
    const t = max === min ? 0.5 : (v - min) / (max - min);
    return 24 + (invert ? t : 1 - t) * 62; // room on top for the last point's label
  };
  const step = values.length > 1 ? 280 / (values.length - 1) : 0;
  const pts = values.map((v, i) => [10 + i * step, y(v)] as const);
  return (
    <svg viewBox="0 0 300 110" style={{ width: '100%', marginTop: 8 }} role="img" aria-label={values.map((v, i) => `${labels[i]}: ${format(v)}`).join(', ')}>
      <polyline className="draw" pathLength={100} points={pts.map(([x, yy]) => `${x},${yy}`).join(' ')} fill="none" stroke={color} strokeWidth="2.5" />
      {pts.map(([x, yy], i) => <circle key={i} cx={x} cy={yy} r="3" fill={color} />)}
      <text x={pts.at(-1)![0]} y={pts.at(-1)![1] - 8} textAnchor="end" fontSize="11" fontWeight="700" fill="#fff">{format(values.at(-1)!)}</text>
      <text x="10" y="104" fontSize="9" fill="rgba(235,235,245,.45)">{labels[0]}</text>
      <text x="290" y="104" fontSize="9" fill="rgba(235,235,245,.45)" textAnchor="end">{labels.at(-1)}</text>
    </svg>
  );
}

const AXIS = 'rgba(235,235,245,.45)';

/** Two-week line with gaps for missing days, an optional per-day band (HRV range) and a dashed baseline. */
export function TrendLine({ values, labels, color, label, format, band, baseline, second }: {
  values: (number | null)[]; labels: string[]; color: string; label: string; format: (v: number) => string;
  band?: { low: number | null; high: number | null }[]; baseline?: number | null; second?: (number | null)[];
}) {
  const present = values.filter((v): v is number => v !== null);
  if (present.length < 2) return null;
  const bandValues = (band ?? []).flatMap((b) => [b.low, b.high]).filter((v): v is number => v !== null);
  const secondValues = (second ?? []).filter((v): v is number => v !== null);
  const min = Math.min(...present, ...bandValues, ...secondValues, baseline ?? Infinity);
  const max = Math.max(...present, ...bandValues, ...secondValues, baseline ?? -Infinity);
  const x = (i: number) => 12 + (i * 276) / (values.length - 1);
  // Room on top for the label over the last point.
  const y = (v: number) => (max === min ? 62 : 96 - ((v - min) / (max - min)) * 68);
  const segments: string[][] = [[]];
  values.forEach((v, i) => (v === null ? segments.push([]) : segments.at(-1)!.push(`${x(i)},${y(v)}`)));
  const bandPoints = band && band.every((b) => b.low !== null && b.high !== null)
    ? [...band.map((b, i) => `${x(i)},${y(b.high!)}`), ...band.map((b, i) => `${x(i)},${y(b.low!)}`).reverse()].join(' ')
    : null;
  const lastIndex = values.findLastIndex((v) => v !== null);
  const summary = `${label}: de ${format(present[0]!)} a ${format(present.at(-1)!)}, mínimo ${format(Math.min(...present))}, máximo ${format(Math.max(...present))}`;
  return (
    <svg viewBox="0 0 300 116" style={{ width: '100%', marginTop: 8 }} role="img" aria-label={summary}>
      {bandPoints && <polygon points={bandPoints} fill={color} opacity=".14" />}
      {baseline !== undefined && baseline !== null && <line x1="12" x2="288" y1={y(baseline)} y2={y(baseline)} stroke="rgba(255,255,255,.28)" strokeDasharray="3 4" />}
      {second && <polyline className="draw" pathLength={100} points={second.flatMap((v, i) => (v === null ? [] : [`${x(i)},${y(v)}`])).join(' ')} fill="none" stroke="rgba(255,255,255,.55)" strokeWidth="1.5" strokeDasharray="4 4" />}
      {segments.filter((s) => s.length > 1).map((s, i) => <polyline key={i} className="draw" pathLength={100} points={s.join(' ')} fill="none" stroke={color} strokeWidth="2.5" strokeLinejoin="round" />)}
      {values.map((v, i) => v !== null && <circle key={i} className="pop" style={{ animationDelay: `${i * 25}ms` }} cx={x(i)} cy={y(v)} r={i === lastIndex ? 4.5 : 2.5} fill={i === lastIndex ? '#fff' : color} stroke={color} strokeWidth={i === lastIndex ? 2.5 : 0} />)}
      <text x={x(lastIndex)} y={y(values[lastIndex]!) - 10} textAnchor="end" fontSize="11" fontWeight="700" fill="#fff" className="num">{format(values[lastIndex]!)}</text>
      <text x="12" y="112" fontSize="9" fill={AXIS}>{labels[0]}</text>
      <text x="288" y="112" fontSize="9" fill={AXIS} textAnchor="end">hoy</text>
    </svg>
  );
}

/** One floating bar per day, from the day's low to its high (Body Battery). */
export function RangeBars({ lows, highs, labels, color, label }: { lows: (number | null)[]; highs: (number | null)[]; labels: string[]; color: string; label: string }) {
  const w = 276 / highs.length;
  const y = (v: number) => 92 - (v / 100) * 84;
  return (
    <svg viewBox="0 0 300 112" style={{ width: '100%', marginTop: 8 }} role="img" aria-label={`${label}: ${highs.map((h, i) => `${labels[i]} ${lows[i] ?? '—'} a ${h ?? '—'}`).join(', ')}`}>
      {[25, 50, 75].map((g) => <line key={g} x1="12" x2="288" y1={y(g)} y2={y(g)} stroke="rgba(255,255,255,.07)" />)}
      {highs.map((h, i) => {
        const lo = lows[i] ?? 0;
        if (h === null) return null;
        return <rect key={i} className="grow" style={{ animationDelay: `${i * 25}ms` }} x={12 + i * w + 2} y={y(h)} width={w - 4} height={Math.max(y(lo) - y(h), 2)} rx="3" fill={color} opacity={i === highs.length - 1 ? 1 : 0.5} />;
      })}
      <text x="12" y="108" fontSize="9" fill={AXIS}>{labels[0]}</text>
      <text x="288" y="108" fontSize="9" fill={AXIS} textAnchor="end">hoy</text>
    </svg>
  );
}

type Stages = { deep: number | null; light: number | null; rem: number | null; awake: number | null };

/** One stacked bar per night: deep, light, REM and awake hours. */
export function StageBars({ nights, labels, label }: { nights: Stages[]; labels: string[]; label: string }) {
  const total = (n: Stages) => (n.deep ?? 0) + (n.light ?? 0) + (n.rem ?? 0) + (n.awake ?? 0);
  const max = Math.max(...nights.map(total), 1);
  const w = 276 / nights.length;
  const parts: [keyof Stages, string][] = [['deep', 'var(--deep)'], ['light', 'var(--light)'], ['rem', 'var(--rem)'], ['awake', 'var(--awake)']];
  return (
    <svg viewBox="0 0 300 120" style={{ width: '100%', marginTop: 8 }} role="img"
      aria-label={`${label}. ${nights.map((n, i) => `${labels[i]}: profundo ${num(n.deep ?? 0, 1)} h, REM ${num(n.rem ?? 0, 1)} h`).join(', ')}`}>
      {nights.map((n, i) => {
        let y = 100;
        return (
          <g key={i} className="grow" style={{ animationDelay: `${i * 25}ms` }}>
            {parts.map(([k, color]) => {
              const h = ((n[k] ?? 0) / max) * 92;
              y -= h;
              return h > 0 && <rect key={k} x={12 + i * w + 2} y={y} width={w - 4} height={h} fill={color} />;
            })}
          </g>
        );
      })}
      <text x="12" y="116" fontSize="9" fill={AXIS}>{labels[0]}</text>
      <text x="288" y="116" fontSize="9" fill={AXIS} textAnchor="end">anoche</text>
    </svg>
  );
}

// Sleep windows are drawn on a 21:00 → 11:00 axis.
const AXIS_START = 21 * 60;
const AXIS_SPAN = 14 * 60;
const onAxis = (hhmm: string) => {
  const [h, m] = hhmm.split(':').map(Number) as [number, number];
  return (((h * 60 + m - AXIS_START) % 1440) + 1440) % 1440;
};

/** One horizontal bar per night, from falling asleep to waking up, with the planned times dashed. */
export function SleepWindows({ nights, labels, label, planBed, planWake }: {
  nights: { bed: string | null; wake: string | null }[]; labels: string[]; label: string; planBed?: string; planWake?: string;
}) {
  const row = 8;
  const height = nights.length * row + 26;
  const x = (hhmm: string) => 40 + (Math.min(onAxis(hhmm), AXIS_SPAN) / AXIS_SPAN) * 250;
  return (
    <svg viewBox={`0 0 300 ${height}`} style={{ width: '100%', marginTop: 8 }} role="img"
      aria-label={`${label}. ${nights.map((n, i) => `${labels[i]}: ${n.bed ?? '—'} a ${n.wake ?? '—'}`).join(', ')}`}>
      {[planBed, planWake].map((t) => t && <line key={t} x1={x(t)} x2={x(t)} y1="0" y2={height - 18} stroke="rgba(255,255,255,.4)" strokeDasharray="3 3" />)}
      {nights.map((n, i) => n.bed && n.wake && (
        <rect key={i} className="grow-x" style={{ animationDelay: `${i * 25}ms` }} x={x(n.bed)} y={i * row + 2} width={Math.max(x(n.wake) - x(n.bed), 2)} height={row - 3} rx="2.5" fill="#b26bff" opacity={i === nights.length - 1 ? 1 : 0.55} />
      ))}
      {['22:00', '01:00', '04:00', '07:00', '10:00'].map((t) => <text key={t} x={x(t)} y={height - 4} fontSize="9" fill={AXIS} textAnchor="middle">{t}</text>)}
    </svg>
  );
}
