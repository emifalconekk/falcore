// Small SVG charts in the mocks' style. Each one only draws; numbers come from the API.
import { useEffect, useId, useRef, useState } from 'react';
import { endLabel, hoursMinutes, num, whole } from '../lib/format';

const WIDTH = 300;

// Text inside the 300-wide charts. They are drawn a bit wider than 300 px on an iPhone, and a little
// narrower inside a chat bubble, so these sizes keep axis text at 11 px or more on screen.
export const AXIS_TEXT = 11.5;
export const AXIS_TITLE = 12.5;
const SCRUB_TEXT = 12;

/** Index of the x closest to `at`, skipping points with no value. */
function nearest(xs: (number | null)[], at: number): number | null {
  let best: number | null = null;
  xs.forEach((x, i) => {
    if (x !== null && (best === null || Math.abs(x - at) < Math.abs(xs[best]! - at))) best = i;
  });
  return best;
}

/**
 * Which point the finger (or the mouse) is over. Touch events, not pointer events: only a
 * non-passive touchmove keeps iOS from scrolling the screen or dragging the sheet meanwhile.
 */
export function useScrub(xs: (number | null)[], { axis = 'x', span = WIDTH }: { axis?: 'x' | 'y'; span?: number } = {}) {
  const ref = useRef<SVGSVGElement>(null);
  const [index, setIndex] = useState<number | null>(null);
  const latest = useRef(xs);
  useEffect(() => {
    latest.current = xs;
  });
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const at = (clientX: number, clientY: number) => {
      const box = el.getBoundingClientRect();
      return nearest(latest.current, axis === 'x' ? ((clientX - box.left) / box.width) * span : ((clientY - box.top) / box.height) * span);
    };
    const onTouch = (e: TouchEvent) => {
      if (e.touches.length !== 1) return;
      if (e.type === 'touchmove' && e.cancelable) e.preventDefault();
      e.stopPropagation();
      setIndex(at(e.touches[0]!.clientX, e.touches[0]!.clientY));
    };
    const onLift = () => setIndex(null);
    const onPointer = (e: PointerEvent) => e.pointerType === 'mouse' && setIndex(e.type === 'pointerleave' ? null : at(e.clientX, e.clientY));
    const listeners: [string, EventListener, AddEventListenerOptions?][] = [
      ['touchstart', onTouch as EventListener, { passive: true }],
      ['touchmove', onTouch as EventListener, { passive: false }],
      ['touchend', onLift],
      ['touchcancel', onLift],
      ['pointermove', onPointer as EventListener],
      ['pointerleave', onPointer as EventListener],
    ];
    for (const [type, fn, options] of listeners) el.addEventListener(type, fn, options);
    return () => {
      for (const [type, fn] of listeners) el.removeEventListener(type, fn);
    };
  }, [axis, span]);
  return { ref, index };
}

/** The point under the finger: a vertical line, a dot on the curve and "date · value" on top. */
export function ScrubMark({ x, y, text, bottom }: { x: number; y?: number; text: string; bottom: number }) {
  const width = text.length * SCRUB_TEXT * 0.6 + 14;
  const left = Math.min(Math.max(x - width / 2, 0), WIDTH - width);
  return (
    <g className="scrub-mark">
      <line x1={x} x2={x} y1="16" y2={bottom} stroke="rgba(255,255,255,.55)" strokeWidth="1" />
      {y !== undefined && <circle cx={x} cy={y} r="4.5" fill="#fff" />}
      <rect x={left} y="-1" width={width} height="18" rx="9" fill="#2c2c2e" />
      <text x={left + width / 2} y="11.5" textAnchor="middle" fontSize={SCRUB_TEXT} fontWeight="700" fill="#fff" className="num">{text}</text>
    </g>
  );
}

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
      <text x="40" y="168" textAnchor="middle" fontSize="18" fill="rgba(235,235,245,.45)">{min}</text>
      <text x="260" y="168" textAnchor="middle" fontSize="18" fill="rgba(235,235,245,.45)">{max}</text>
    </svg>
  );
}

/** A value inside a band (HRV balanced range). `span` is the drawing width, so a wide card keeps the same marks size. */
export function RangeBar({ value, low, high, color = '#30d158', span = 140 }: { value: number; low: number; high: number; color?: string; span?: number }) {
  const lo = Math.min(low, value) - 10;
  const hi = Math.max(high, value) + 10;
  const x = (v: number) => ((v - lo) / (hi - lo)) * span;
  return (
    <svg viewBox={`0 0 ${span} 36`} style={{ width: '100%', marginTop: 10 }} aria-hidden="true">
      <rect x="0" y="12" width={span} height="8" rx="4" fill="rgba(255,255,255,.08)" />
      <rect x={x(low)} y="12" width={x(high) - x(low)} height="8" rx="4" fill="rgba(48,209,88,.45)" />
      <circle cx={x(value)} cy="16" r="6" fill="#fff" stroke={color} strokeWidth="2.5" />
      <text x={x(low)} y="33" fontSize="13.5" fill="rgba(235,235,245,.45)">{whole(low)}</text>
      <text x={x(high)} y="33" fontSize="13.5" fill="rgba(235,235,245,.45)" textAnchor="end">{whole(high)}</text>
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

/** Round values for an axis (25, 50 for a top of 70), whole ones when the data is whole. */
function axisTicks(max: number, whole: boolean): number[] {
  const rough = max / 2;
  const power = 10 ** Math.floor(Math.log10(rough));
  const step = Math.max([5, 2.5, 2, 1].map((m) => m * power).find((s) => s <= rough) ?? power, whole ? 1 : 0);
  if (!step) return [];
  const ticks: number[] = [];
  for (let v = step; v <= max + 1e-9; v += step) ticks.push(v);
  return ticks;
}

/** Labels under every bar when they fit; with many bars, only the first and the last. */
const showsLabel = (i: number, count: number) => count <= 14 || i === 0 || i === count - 1;

/**
 * Vertical bars, one per item, with an optional highlighted last bar.
 * `tips` name each bar under the finger when `labels` are too short (a weekday letter).
 */
export function Bars({ values, labels, tips = labels, color, unit = '', format = (v) => `${num(Math.round(v))}${unit}`, label, target }: {
  values: number[]; labels: string[]; tips?: string[]; color: string; unit?: string; format?: (v: number) => string; label?: string; target?: number | null;
}) {
  const max = Math.max(...values, target ?? 0, 1);
  const w = WIDTH / values.length;
  const gap = Math.min(6, w * 0.3);
  const { ref, index } = useScrub(values.map((_, i) => i * w + w / 2));
  const points = values.map((v, i) => `${tips[i]}: ${format(v)}`).join(', ');
  return (
    <svg ref={ref} className="scrub" viewBox="0 0 300 120" style={{ width: '100%', marginTop: 8 }} role="img" aria-label={label ? `${label}. ${points}` : points}>
      {axisTicks(max, values.every(Number.isInteger)).map((v) => (
        <g key={v} className="axis">
          <line x1="0" x2="300" y1={100 - (v / max) * 90} y2={100 - (v / max) * 90} stroke="rgba(255,255,255,.07)" />
          <text className="axis-value num" x="300" y={100 - (v / max) * 90 - 2} textAnchor="end" fontSize={AXIS_TEXT} fill="rgba(235,235,245,.45)">{format(v)}</text>
        </g>
      ))}
      {target !== undefined && target !== null && <line x1="0" x2="300" y1={100 - (target / max) * 90} y2={100 - (target / max) * 90} stroke="rgba(255,255,255,.4)" strokeDasharray="3 4" />}
      {values.map((v, i) => {
        const h = (v / max) * 90;
        const lit = index === null ? i === values.length - 1 : i === index;
        return (
          <g key={i}>
            <rect className="grow" style={{ animationDelay: `${i * Math.min(30, 450 / values.length)}ms` }} x={i * w + gap / 2} y={100 - h} width={w - gap} height={Math.max(h, 1)} rx={Math.min(3, (w - gap) / 2)} fill={color} opacity={lit ? 1 : 0.55} />
            {showsLabel(i, values.length) && <text x={i * w + w / 2} y="116" textAnchor={values.length > 14 ? (i === 0 ? 'start' : 'end') : 'middle'} fontSize={AXIS_TEXT} fill="rgba(235,235,245,.45)">{labels[i]}</text>}
          </g>
        );
      })}
      {index !== null && <ScrubMark x={index * w + w / 2} text={`${tips[index]} · ${format(values[index]!)}`} bottom={100} />}
    </svg>
  );
}

/** Line chart with a value per point; `invert` puts lower values higher (paces). */
export function Line({ values, labels, color, invert = false, format, band }: {
  values: number[]; labels: string[]; color: string; invert?: boolean; format: (v: number) => string;
  /** A range drawn as a shaded band, named in the chart's description (the calm zone of the load). */
  band?: { low: number; high: number; text: string };
}) {
  if (values.length === 0) return null;
  const min = Math.min(...values, band?.low ?? Infinity);
  const max = Math.max(...values, band?.high ?? -Infinity);
  const y = (v: number) => {
    const t = max === min ? 0.5 : (v - min) / (max - min);
    return 24 + (invert ? t : 1 - t) * 62; // room on top for the last point's label
  };
  const step = values.length > 1 ? 280 / (values.length - 1) : 0;
  const pts = values.map((v, i) => [10 + i * step, y(v)] as const);
  const { ref, index } = useScrub(pts.map(([x]) => x));
  return (
    <svg ref={ref} className="scrub" viewBox="0 0 300 110" style={{ width: '100%', marginTop: 8 }} role="img"
      aria-label={`${values.map((v, i) => `${labels[i]}: ${format(v)}`).join(', ')}${band ? `. ${band.text}` : ''}`}>
      {band && <rect className="calm-band" x="10" width="280" y={Math.min(y(band.low), y(band.high))} height={Math.abs(y(band.high) - y(band.low))} fill="rgba(48,209,88,.12)" />}
      <polyline className="draw" pathLength={100} points={pts.map(([x, yy]) => `${x},${yy}`).join(' ')} fill="none" stroke={color} strokeWidth="2.5" />
      {pts.map(([x, yy], i) => <circle key={i} cx={x} cy={yy} r="3" fill={color} />)}
      {index === null
        ? <text x={pts.at(-1)![0]} y={pts.at(-1)![1] - 8} textAnchor="end" fontSize="11" fontWeight="700" fill="#fff">{format(values.at(-1)!)}</text>
        : <ScrubMark x={pts[index]![0]} y={pts[index]![1]} text={`${labels[index]} · ${format(values[index]!)}`} bottom={92} />}
      <text x="10" y="104" fontSize={AXIS_TEXT} fill="rgba(235,235,245,.45)">{labels[0]}</text>
      <text x="290" y="104" fontSize={AXIS_TEXT} fill="rgba(235,235,245,.45)" textAnchor="end">{labels.at(-1)}</text>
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
  const { ref, index } = useScrub(values.map((v, i) => (v === null ? null : x(i))));
  // With a year of points the dots would merge into a second line: only the last one stays.
  const dots = values.length <= 31;
  const summary = `${label}: de ${format(present[0]!)} a ${format(present.at(-1)!)}, mínimo ${format(Math.min(...present))}, máximo ${format(Math.max(...present))}`;
  return (
    <svg ref={ref} className="scrub" viewBox="0 0 300 116" style={{ width: '100%', marginTop: 8 }} role="img" aria-label={summary}>
      {bandPoints && <polygon points={bandPoints} fill={color} opacity=".14" />}
      {baseline !== undefined && baseline !== null && <line x1="12" x2="288" y1={y(baseline)} y2={y(baseline)} stroke="rgba(255,255,255,.28)" strokeDasharray="3 4" />}
      {second && <polyline className="draw" pathLength={100} points={second.flatMap((v, i) => (v === null ? [] : [`${x(i)},${y(v)}`])).join(' ')} fill="none" stroke="rgba(255,255,255,.55)" strokeWidth="1.5" strokeDasharray="4 4" />}
      {segments.filter((s) => s.length > 1).map((s, i) => <polyline key={i} className="draw" pathLength={100} points={s.join(' ')} fill="none" stroke={color} strokeWidth="2.5" strokeLinejoin="round" />)}
      {values.map((v, i) => v !== null && (dots || i === lastIndex) && <circle key={i} className="pop" style={{ animationDelay: `${i * 25}ms` }} cx={x(i)} cy={y(v)} r={i === lastIndex ? 4.5 : 2.5} fill={i === lastIndex ? '#fff' : color} stroke={color} strokeWidth={i === lastIndex ? 2.5 : 0} />)}
      {index === null
        ? <text x={x(lastIndex)} y={y(values[lastIndex]!) - 10} textAnchor="end" fontSize="11" fontWeight="700" fill="#fff" className="num">{format(values[lastIndex]!)}</text>
        : <ScrubMark x={x(index)} y={y(values[index]!)} text={`${labels[index]} · ${format(values[index]!)}`} bottom={100} />}
      <text x="12" y="112" fontSize={AXIS_TEXT} fill={AXIS}>{labels[0]}</text>
      <text x="288" y="112" fontSize={AXIS_TEXT} fill={AXIS} textAnchor="end">{endLabel(labels)}</text>
    </svg>
  );
}

/** One floating bar per day, from the day's low to its high (Body Battery). */
export function RangeBars({ lows, highs, labels, color, label }: { lows: (number | null)[]; highs: (number | null)[]; labels: string[]; color: string; label: string }) {
  const w = 276 / highs.length;
  const y = (v: number) => 92 - (v / 100) * 84;
  const { ref, index } = useScrub(highs.map((h, i) => (h === null ? null : 12 + i * w + w / 2)));
  return (
    <svg ref={ref} className="scrub" viewBox="0 0 300 112" style={{ width: '100%', marginTop: 8 }} role="img" aria-label={`${label}: ${highs.map((h, i) => `${labels[i]} ${lows[i] ?? '—'} a ${h ?? '—'}`).join(', ')}`}>
      {[25, 50, 75].map((g) => <line key={g} x1="12" x2="288" y1={y(g)} y2={y(g)} stroke="rgba(255,255,255,.07)" />)}
      {highs.map((h, i) => {
        const lo = lows[i] ?? 0;
        if (h === null) return null;
        const lit = index === null ? i === highs.length - 1 : i === index;
        return <rect key={i} className="grow" style={{ animationDelay: `${i * 25}ms` }} x={12 + i * w + 2} y={y(h)} width={w - 4} height={Math.max(y(lo) - y(h), 2)} rx="3" fill={color} opacity={lit ? 1 : 0.5} />;
      })}
      {index !== null && <ScrubMark x={12 + index * w + w / 2} text={`${labels[index]} · ${lows[index] ?? '—'} a ${highs[index]}`} bottom={92} />}
      <text x="12" y="108" fontSize={AXIS_TEXT} fill={AXIS}>{labels[0]}</text>
      <text x="288" y="108" fontSize={AXIS_TEXT} fill={AXIS} textAnchor="end">{endLabel(labels)}</text>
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
  const { ref, index } = useScrub(nights.map((n, i) => (total(n) ? 12 + i * w + w / 2 : null)));
  const night = index === null ? null : nights[index]!;
  return (
    <svg ref={ref} className="scrub" viewBox="0 0 300 120" style={{ width: '100%', marginTop: 8 }} role="img"
      aria-label={`${label}. ${nights.map((n, i) => `${labels[i]}: profundo ${num(n.deep ?? 0, 1)} h, REM ${num(n.rem ?? 0, 1)} h`).join(', ')}`}>
      {nights.map((n, i) => {
        let y = 100;
        return (
          <g key={i} className="grow" style={{ animationDelay: `${i * 25}ms` }} opacity={index === null || index === i ? 1 : 0.55}>
            {parts.map(([k, color]) => {
              const h = ((n[k] ?? 0) / max) * 92;
              y -= h;
              return h > 0 && <rect key={k} x={12 + i * w + 2} y={y} width={w - 4} height={h} fill={color} />;
            })}
          </g>
        );
      })}
      {night && <ScrubMark x={12 + index! * w + w / 2} text={`${labels[index!]} · ${hoursMinutes(total(night))} · profundo ${hoursMinutes(night.deep ?? 0)}`} bottom={100} />}
      <text x="12" y="116" fontSize={AXIS_TEXT} fill={AXIS}>{labels[0]}</text>
      <text x="288" y="116" fontSize={AXIS_TEXT} fill={AXIS} textAnchor="end">anoche</text>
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

const hhmm = (axisMinute: number) => {
  const t = (axisMinute + AXIS_START) % 1440;
  return `${String(Math.floor(t / 60)).padStart(2, '0')}:${String(t % 60).padStart(2, '0')}`;
};

/** Hour labels near an edge hang inward, so none is cut. */
const edgeAnchor = (x: number) => (x > 280 ? 'end' : x < 20 ? 'start' : 'middle');

/** One horizontal bar per night, from falling asleep to waking up; the finger picks a night. `tips` name each night. */
export function SleepWindows({ nights, labels, tips = labels, label }: { nights: { bed: string | null; wake: string | null }[]; labels: string[]; tips?: string[]; label: string }) {
  // Few nights get a taller row with the day written beside it.
  const named = nights.length <= 14;
  const row = named ? 14 : 8;
  const top = 20;
  const height = top + nights.length * row + 14;
  const left = named ? 22 : 40;
  const x = (t: string) => left + (Math.min(onAxis(t), AXIS_SPAN) / AXIS_SPAN) * (290 - left);
  const { ref, index } = useScrub(nights.map((n, i) => (n.bed && n.wake ? top + i * row + row / 2 : null)), { axis: 'y', span: height });
  const picked = index === null ? null : nights[index]!;
  return (
    <svg ref={ref} className="scrub" viewBox={`0 0 300 ${height}`} style={{ width: '100%', marginTop: 8 }} role="img"
      aria-label={`${label}. ${nights.map((n, i) => `${tips[i]}: ${n.bed ?? '—'} a ${n.wake ?? '—'}`).join(', ')}`}>
      {nights.map((n, i) => (
        <g key={i}>
          {named && <text className="bar-day" x="0" y={top + i * row + row - 4} fontSize={AXIS_TEXT} fill={AXIS}>{labels[i]}</text>}
          {n.bed && n.wake && (
            <rect className="grow-x" style={{ animationDelay: `${i * 25}ms` }} x={x(n.bed)} y={top + i * row + 2} width={Math.max(x(n.wake) - x(n.bed), 2)} height={row - 4} rx="2.5" fill="#b26bff"
              opacity={(index === null ? i === nights.length - 1 : i === index) ? 1 : 0.55} />
          )}
        </g>
      ))}
      {['22:00', '01:00', '04:00', '07:00', '10:00'].map((t) => <text key={t} className="axis-value" x={x(t)} y={height - 3} fontSize={AXIS_TEXT} fill={AXIS} textAnchor={edgeAnchor(x(t))}>{t}</text>)}
      {picked?.bed && picked.wake && <ScrubMark x={(x(picked.bed) + x(picked.wake)) / 2} text={`${tips[index!]} · ${picked.bed} a ${picked.wake}`} bottom={top + index! * row + 2} />}
    </svg>
  );
}

const STAGE_ROWS = { awake: 0, rem: 1, light: 2, deep: 3 } as const;
const STAGE_COLORS = { awake: 'var(--awake)', rem: 'var(--rem)', light: 'var(--light)', deep: 'var(--deep)' } as const;
const STAGE_NAMES = { awake: 'despierto', rem: 'REM', light: 'ligero', deep: 'profundo' } as const;

const STAGE_TITLES = { awake: 'Despierto', rem: 'REM', light: 'Ligero', deep: 'Profundo' } as const;
const SCRUB_STEP_MIN = 5;

/** The night segment by segment: despierto on top, profundo at the bottom, on the night's own time axis; the finger shows hour and phase. */
export function Hypnogram({ levels, label }: { levels: { start: string; end: string; stage: keyof typeof STAGE_ROWS }[]; label: string }) {
  const from = onAxis(levels[0]!.start);
  const span = Math.max(onAxis(levels.at(-1)!.end) - from, 1);
  const xAt = (m: number) => 8 + ((m - from) / span) * 284;
  const x = (t: string) => xAt(onAxis(t));
  const top = 20;
  // Whole hours on the axis (it starts at 21:00, so whole axis hours are whole clock hours), every 2 h on a long night.
  const step = span > 6 * 60 ? 120 : 60;
  const hours: number[] = [];
  for (let m = Math.ceil(from / step) * step; m <= from + span; m += step) hours.push(m);
  const minutes: number[] = [];
  for (let m = from; m <= from + span; m += SCRUB_STEP_MIN) minutes.push(m);
  const { ref, index } = useScrub(minutes.map(xAt));
  const at = index === null ? null : minutes[index]!;
  const stage = at === null ? null : (levels.find((l) => onAxis(l.start) <= at && at < onAxis(l.end)) ?? levels.at(-1)!).stage;
  return (
    <svg ref={ref} className="scrub" viewBox="0 0 300 110" style={{ width: '100%', marginTop: 8 }} role="img"
      aria-label={`${label}. ${levels.map((l) => `${l.start} a ${l.end} ${STAGE_NAMES[l.stage]}`).join(', ')}`}>
      {levels.map((l, i) => (
        <rect key={i} x={x(l.start)} y={top + STAGE_ROWS[l.stage] * 18} width={Math.max(x(l.end) - x(l.start), 1)} height="14" rx="2" fill={STAGE_COLORS[l.stage]} />
      ))}
      {hours.map((m) => <text key={m} className="axis-value" x={xAt(m)} y="106" fontSize={AXIS_TEXT} fill={AXIS} textAnchor={edgeAnchor(xAt(m))}>{hhmm(m)}</text>)}
      {at !== null && stage && <ScrubMark x={xAt(at)} text={`${hhmm(at).replace(/^0/, '')} · ${STAGE_TITLES[stage]}`} bottom={top + 4 * 18} />}
    </svg>
  );
}
