import { useId } from 'react';
import type { Drawing, Shape } from '@panel/core';

// Scriptable can't round the ends of see-through lines without showing the overlap, so neither does the preview.
const cap = (color: string) => (color.length === 7 ? 'round' : 'butt');
const ANCHOR = { left: 'start', center: 'middle', right: 'end' } as const;

function Mark({ s }: { s: Shape }) {
  switch (s.kind) {
    case 'rect': return <rect x={s.x} y={s.y} width={s.w} height={s.h} rx={s.r} fill={s.fill} />;
    case 'dot': return <circle cx={s.x} cy={s.y} r={s.r} fill={s.fill} />;
    case 'line': return <polyline points={s.points.join(' ')} fill="none" stroke={s.color} strokeWidth={s.width} strokeLinecap={cap(s.color)} strokeLinejoin="round" />;
    case 'text': return <text x={s.x} y={s.y + s.size * 0.95} fontSize={s.size} fontWeight={s.bold ? 700 : 400} fill={s.color} textAnchor={ANCHOR[s.align]}>{s.text}</text>;
  }
}

/** The same shapes Scriptable paints on the iPhone. */
export function WidgetPreview({ drawing: { w, h, background, shapes } }: { drawing: Drawing }) {
  const id = useId();
  return (
    <svg className="widget-art" viewBox={`0 0 ${w} ${h}`} style={background.length ? undefined : { maxWidth: w }} aria-hidden="true">
      {background.length > 0 && (
        <>
          <linearGradient id={id} x1="0" y1="0" x2="1" y2="1">
            {background.map((color, i) => <stop key={i} offset={i / (background.length - 1)} stopColor={color} />)}
          </linearGradient>
          <rect width={w} height={h} rx={22} fill={`url(#${id})`} />
        </>
      )}
      {shapes.map((s, i) => <Mark key={i} s={s} />)}
    </svg>
  );
}
