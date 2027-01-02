// How a run felt, as logged on the watch: the small face of the list and the part of the run's sheet.
import { FEEL_NAMES, type RunFeel } from '@panel/core';
import { FEEL_COLORS } from './colors';
import { Section } from './SheetParts';

const MOUTHS = ['M8 16.5q4-4 8 0', 'M8.5 16q3.5-2 7 0', 'M8.5 15.5h7', 'M8.5 15q3.5 2 7 0', 'M8 14.2q4 4.6 8 0'];
const EFFORTS = Array.from({ length: 10 }, (_, i) => i + 1);

function Face({ feel, on }: { feel: number; on: boolean }) {
  return (
    <svg className={on ? 'face on' : 'face'} viewBox="0 0 24 24" style={on ? { color: FEEL_COLORS[feel - 1] } : undefined} aria-hidden="true">
      <circle cx="12" cy="12" r="9.5" /><path d="M9 9.5v.6M15 9.5v.6" /><path d={MOUTHS[feel - 1]} />
    </svg>
  );
}

/** The face with the effort next to it, for a row of the list. */
export function FeelMark({ feel, rpe }: RunFeel) {
  if (!feel && !rpe) return null;
  const words = [feel && `sensación ${FEEL_NAMES[feel - 1]!.toLowerCase()}`, rpe && `esfuerzo ${rpe} de 10`].filter(Boolean).join(', ');
  return (
    <span className="feel-mark" role="img" aria-label={words.charAt(0).toUpperCase() + words.slice(1)}>
      {feel ? <Face feel={feel} on /> : null}
      <span>{rpe}</span>
    </span>
  );
}

export function FeelSection({ feel, rpe }: RunFeel) {
  if (!feel && !rpe) return null;
  return (
    <Section title="Cómo la sentiste">
      {feel ? (
        <>
          <div className="feel-row"><span>Sensación</span><b style={{ color: FEEL_COLORS[feel - 1] }}>{FEEL_NAMES[feel - 1]}</b></div>
          <div className="faces">{MOUTHS.map((_, i) => <Face key={i} feel={i + 1} on={i + 1 === feel} />)}</div>
        </>
      ) : null}
      {rpe ? (
        <>
          <div className="feel-row"><span>Esfuerzo</span><b>{rpe} de 10</b></div>
          <div className="effort-bar" aria-hidden="true">{EFFORTS.map((n) => <i key={n} className={n <= rpe ? 'on' : undefined} />)}</div>
        </>
      ) : null}
    </Section>
  );
}
