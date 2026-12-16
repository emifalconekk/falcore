// Runalyze-style "effective VO2max": oxygen cost of the run's speed divided by the %VO2max
// implied by its heart rate (Swain: %VO2max = (%HRmax - 0.37) / 0.64).
const MIN_DISTANCE_M = 3000;
const SHAPE_WINDOW_DAYS = 30;

export type RunForVdot = { distanceM: number; durationSec: number; avgHr: number | null };

export function effectiveVdot(run: RunForVdot, maxHr: number): number | null {
  if (run.avgHr === null || run.distanceM < MIN_DISTANCE_M || run.durationSec <= 0) return null;
  const metersPerMinute = run.distanceM / (run.durationSec / 60);
  const vo2 = -4.6 + 0.182258 * metersPerMinute + 0.000104 * metersPerMinute ** 2;
  const fraction = (run.avgHr / maxHr - 0.37) / 0.64;
  if (fraction <= 0.3) return null;
  return vo2 / Math.min(fraction, 1);
}

export type VdotSample = { date: string; vdot: number; durationSec: number };

function daysBetween(from: string, to: string): number {
  return (Date.parse(to) - Date.parse(from)) / 86_400_000;
}

/** Duration-weighted mean of the last 30 days, scaled by a race calibration factor. */
export function vdotShape(samples: VdotSample[], today: string, calibration: number): number | null {
  const recent = samples.filter((s) => daysBetween(s.date, today) <= SHAPE_WINDOW_DAYS && daysBetween(s.date, today) >= 0);
  const weight = recent.reduce((sum, s) => sum + s.durationSec, 0);
  if (weight === 0) return null;
  return (recent.reduce((sum, s) => sum + s.vdot * s.durationSec, 0) / weight) * calibration;
}

// Daniels: current fitness comes from quality sessions, tests and races of the last 6 weeks.
const QUALITY_WINDOW_DAYS = 42;

/** `counts`: a quality session, a test or a race; easy runs never move the current VDOT. */
export type QualitySample = VdotSample & { counts: boolean };
/** `from` is the date of the session it comes from when only an old one is left; null when it had to fall back to every run. */
export type VdotNow = { vdot: number; stale: boolean; from: string | null };

export function vdotNow(samples: QualitySample[], today: string, calibration: number): VdotNow | null {
  const past = samples.filter((s) => daysBetween(s.date, today) >= 0);
  const quality = past.filter((s) => s.counts).sort((a, b) => a.date.localeCompare(b.date));
  const recent = quality.filter((s) => daysBetween(s.date, today) <= QUALITY_WINDOW_DAYS);
  if (recent.length) {
    const weight = recent.reduce((sum, s) => sum + s.durationSec, 0);
    const vdot = (recent.reduce((sum, s) => sum + s.vdot * s.durationSec, 0) / weight) * calibration;
    return { vdot, stale: false, from: recent.at(-1)!.date };
  }
  const last = quality.at(-1);
  if (last) return { vdot: last.vdot * calibration, stale: true, from: last.date };
  const shape = vdotShape(past, today, calibration);
  return shape === null ? null : { vdot: shape, stale: true, from: null };
}

/** Factor that makes the effective VDOT of a race match its real VDOT. */
export function calibrationFactor(raceVdot: number, raceEffectiveVdot: number): number {
  return raceVdot / raceEffectiveVdot;
}
