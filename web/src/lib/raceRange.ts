import { raceTimeForVdot, type VdotRange } from '@panel/core';
import { clock } from './format';

/** "21:40 a 22:30"; a single time when both ends read the same, as after a test. */
export function timeRange(fast: number, slow: number): string {
  const [from, to] = [clock(fast), clock(slow)];
  return from === to ? from : `${from} a ${to}`;
}

/** What a VDOT range predicts for a distance. */
export const raceRange = (meters: number, { low, high }: VdotRange): string => timeRange(raceTimeForVdot(meters, high), raceTimeForVdot(meters, low));
