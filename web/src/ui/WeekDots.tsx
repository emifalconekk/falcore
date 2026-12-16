import type { SleepGoalView } from '@panel/core';
import { shortDate } from '../lib/format';

const MET_NAMES = { true: 'cumplida', false: 'no cumplida', null: 'sin datos' } as const;

/** One dot per night of the week: full when met, hollow when not, faint without data. */
export function WeekDots({ week }: { week: SleepGoalView['progress']['week'] }) {
  const label = week.map((d) => `${shortDate(d.date)} ${MET_NAMES[String(d.met) as keyof typeof MET_NAMES]}`).join(', ');
  return (
    <svg viewBox="0 0 154 22" style={{ width: 154, marginTop: 8 }} role="img" aria-label={label}>
      {week.map((d, i) => (
        <circle key={d.date} cx={11 + i * 22} cy="11" r="7" fill={d.met ? 'var(--deep)' : 'none'}
          stroke={d.met === null ? 'rgba(255,255,255,.15)' : 'var(--deep)'} strokeWidth="2" strokeDasharray={d.met === null ? '2 3' : undefined} />
      ))}
    </svg>
  );
}
