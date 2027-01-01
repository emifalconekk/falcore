// Daniels & Gilbert (1979) oxygen-cost and time-limit curves, as used by Runalyze.
import { isWork, type Lap } from './run-detail';

const MIN_DISTANCE_M = 1500;
const MAX_DISTANCE_M = 42195;
// The watch measures a marathon a little long.
const GPS_EXCESS = 1.02;
const MIN_VDOT = 20;
const MAX_VDOT = 85;

export const RACE_DISTANCES_M = { '5K': 5000, '10K': 10000, '21K': 21097.5 } as const;
/** The four classic distances, named as the athlete reads them. */
export const PREDICTION_DISTANCES_M = { '5K': 5000, '10K': 10000, Media: 21097.5, 'Maratón': 42195 } as const;

function oxygenCost(metersPerMinute: number): number {
  return -4.6 + 0.182258 * metersPerMinute + 0.000104 * metersPerMinute ** 2;
}

function fractionSustainable(minutes: number): number {
  return 0.8 + 0.1894393 * Math.exp(-0.012778 * minutes) + 0.2989558 * Math.exp(-0.1932605 * minutes);
}

export function vdotFromRace(distanceM: number, timeSec: number): number {
  if (distanceM < MIN_DISTANCE_M || distanceM > MAX_DISTANCE_M) {
    throw new RangeError(`Distance must be ${MIN_DISTANCE_M}–${MAX_DISTANCE_M} m`);
  }
  const minutes = timeSec / 60;
  return oxygenCost(distanceM / minutes) / fractionSustainable(minutes);
}

/**
 * VDOT of a test or a race from its watch laps: the best stretch of consecutive hard laps, so an easy trot before it
 * never counts, whether or not the watch had it as a warm-up. Null when no stretch fits the table.
 */
export function allOutVdot(laps: Lap[]): number | null {
  let best: number | null = null;
  laps.forEach((_, first) => {
    let meters = 0;
    let seconds = 0;
    for (const lap of laps.slice(first)) {
      if (!isWork(lap)) break;
      meters += lap.distance;
      seconds += lap.duration;
      if (seconds <= 0 || meters < MIN_DISTANCE_M || meters > MAX_DISTANCE_M * GPS_EXCESS) continue;
      const vdot = vdotFromRace(Math.min(meters, MAX_DISTANCE_M), seconds);
      if (vdot >= MIN_VDOT && vdot <= MAX_VDOT && (best === null || vdot > best)) best = vdot;
    }
  });
  return best;
}

/** Race time in seconds that a given VDOT predicts; solved by bisection. */
export function raceTimeForVdot(distanceM: number, vdot: number): number {
  if (vdot < MIN_VDOT || vdot > MAX_VDOT) {
    throw new RangeError(`VDOT must be ${MIN_VDOT}–${MAX_VDOT}`);
  }
  let fast = 3;
  let slow = 400;
  while (slow - fast > 1e-6) {
    const mid = (fast + slow) / 2;
    if (vdotFromRace(distanceM, mid * 60) > vdot) fast = mid;
    else slow = mid;
  }
  return ((fast + slow) / 2) * 60;
}
