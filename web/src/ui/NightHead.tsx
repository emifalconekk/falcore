import type { NightView } from '@panel/core';
import { hoursMinutes, whole } from '../lib/format';
import { Ring } from './charts';
import { SCORE_COLOR } from './colors';

/** A night at a glance: its score, the hours slept and from when to when. */
export function NightHead({ n }: { n: NightView }) {
  return (
    <div className="row" style={{ gap: 16 }}>
      {n.score !== null && <Ring value={n.score} max={100} color={SCORE_COLOR(n.score)} size={84} label={whole(n.score)} />}
      <div>
        {n.hours !== null && <div className="big num" style={{ fontSize: 30 }}>{hoursMinutes(n.hours)}</div>}
        {n.start && n.end && <div className="mut num">{n.start} → {n.end}</div>}
      </div>
    </div>
  );
}
