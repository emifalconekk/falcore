/** Lower bound (bpm) of zones 2 to 5; the athlete's values live in the database. */
export type ZoneFloors = readonly [number, number, number, number];

export function zoneOf(heartRate: number, floors: ZoneFloors): 1 | 2 | 3 | 4 | 5 {
  const above = floors.filter((floor) => heartRate >= floor).length;
  return (above + 1) as 1 | 2 | 3 | 4 | 5;
}

/** Speed in m/min where the oxygen cost equals the given VO2 (inverse of Daniels' cost curve). */
function velocityForVo2(vo2: number): number {
  const a = 0.000104;
  const b = 0.182258;
  const c = -4.6 - vo2;
  return (-b + Math.sqrt(b * b - 4 * a * c)) / (2 * a);
}

function paceAt(vdot: number, fraction: number): number {
  return 1000 / (velocityForVo2(vdot * fraction) / 60);
}

export type TrainingPaces = {
  easy: { fast: number; slow: number };
  marathon: number;
  threshold: number;
  interval: number;
};

/** Daniels training paces in seconds per km. */
export function trainingPaces(vdot: number): TrainingPaces {
  return {
    easy: { fast: paceAt(vdot, 0.7), slow: paceAt(vdot, 0.62) },
    marathon: paceAt(vdot, 0.82),
    threshold: paceAt(vdot, 0.88),
    interval: paceAt(vdot, 0.975),
  };
}

export function kmhFromPace(secPerKm: number): number {
  return 3600 / secPerKm;
}

const EF_MIN_S = 20 * 60; // shorter runs are mostly the heart rate still climbing

/** Efficiency factor: meters per minute over average heart rate. Null unless the whole run was easy: reps and strides reach `hardHr`. */
export function efficiencyFactor(
  run: { distanceM: number | null; durationSec: number | null; avgHr: number | null; maxHr: number | null },
  easyBand: readonly [number, number],
  hardHr: number,
): number | null {
  const { distanceM, durationSec, avgHr, maxHr } = run;
  if (!distanceM || !durationSec || !avgHr || !maxHr) return null;
  if (durationSec < EF_MIN_S || avgHr < easyBand[0] || avgHr > easyBand[1] || maxHr >= hardHr) return null;
  return distanceM / (durationSec / 60) / avgHr;
}

export type EasyRun = { paceSecPerKm: number; avgHr: number };

/** Pace each easy run would have at the target HR (speed scales with HR), median of all. */
export function paceAtHeartRate(runs: EasyRun[], targetHr: number, easyBand: readonly [number, number]): number | null {
  const paces = runs
    .filter((run) => run.avgHr >= easyBand[0] && run.avgHr <= easyBand[1])
    .map((run) => run.paceSecPerKm * (run.avgHr / targetHr))
    .sort((a, b) => a - b);
  if (paces.length === 0) return null;
  const mid = Math.floor(paces.length / 2);
  return paces.length % 2 ? paces[mid]! : (paces[mid - 1]! + paces[mid]!) / 2;
}
