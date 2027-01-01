// Daniels & Gilbert (1979) oxygen-cost and time-limit curves, as used by Runalyze.
import { isWork, type Lap } from './run-detail';

const MIN_DISTANCE_M = 1500;
const MAX_DISTANCE_M = 42195;
// How far the watch's distance can be from the official one.
const GPS_ERROR = 0.03;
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

/** The runs of consecutive hard laps. When the watch guided a workout, the laps after its last step are not part of it. */
function hardBlocks(laps: Lap[]): Lap[][] {
  const guided = laps.some((lap) => lap.wktStepIndex !== undefined);
  const blocks: Lap[][] = [[]];
  for (const lap of laps) {
    if (isWork(lap) && (!guided || lap.wktStepIndex !== undefined)) blocks.at(-1)!.push(lap);
    else blocks.push([]);
  }
  return blocks;
}

/**
 * VDOT of a test or a race by its real distance and time. A race of known distance is the stretch of hard laps that covers
 * it; any other effort goes up to the last hard lap, so slowing down at the end counts. An easy trot before it is left out.
 * Null when no stretch fits the table.
 */
export function allOutVdot(laps: Lap[], raceDistanceM?: number | null): number | null {
  const efforts = hardBlocks(laps).flatMap((block) =>
    block.flatMap((_, first) => {
      const ends = raceDistanceM ? block.map((_, i) => i + 1).slice(first) : [block.length];
      return ends.map((end) => stretch(block.slice(first, end)));
    }),
  );
  const vdots = efforts
    .filter((e) => e.seconds > 0 && e.meters >= MIN_DISTANCE_M && e.meters <= MAX_DISTANCE_M * (1 + GPS_ERROR))
    .filter((e) => !raceDistanceM || Math.abs(e.meters - raceDistanceM) <= raceDistanceM * GPS_ERROR)
    .map((e) => vdotFromRace(Math.min(e.meters, MAX_DISTANCE_M), e.seconds))
    .filter((vdot) => vdot >= MIN_VDOT && vdot <= MAX_VDOT);
  return vdots.length ? Math.max(...vdots) : null;
}

const stretch = (laps: Lap[]) => ({ meters: laps.reduce((sum, l) => sum + l.distance, 0), seconds: laps.reduce((sum, l) => sum + l.duration, 0) });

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
