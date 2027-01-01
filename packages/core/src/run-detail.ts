// A run's detail from Garmin: the watch laps grouped into the workout's steps, and heart rate second by second.

import { mean } from './stats';

/** The fields the panel keeps from Garmin's `lapDTOs`. */
export type Lap = { intensityType: string; wktStepIndex?: number; duration: number; distance: number; averageHR?: number; maxHR?: number };
export type RunSegment = { kind: 'warmup' | 'work' | 'rest' | 'cooldown' | 'other'; start: number; seconds: number; meters: number; avgHr: number | null; maxHr: number | null };
/** Seconds from the start, beats per minute, metres per second. */
export type HrSample = { t: number; hr: number | null; speed: number | null };

const KIND: Record<string, RunSegment['kind']> = { WARMUP: 'warmup', ACTIVE: 'work', INTERVAL: 'work', RECOVERY: 'rest', REST: 'rest', COOLDOWN: 'cooldown' };
export const isWork = (lap: Lap): boolean => KIND[lap.intensityType] === 'work';
const SAMPLE_EVERY_S = 5;
const RAMP_S = 120;
const SETTLE_S = 600;
const HR_BAND = 3;

/** Consecutive laps of the same workout step are one segment (auto-lap splits a long rep into several laps). */
export function segmentsOf(laps: Lap[]): RunSegment[] {
  const segments: (RunSegment & { step: string; hrTime: number })[] = [];
  let clock = 0;
  for (const l of laps) {
    const step = `${l.intensityType}:${l.wktStepIndex ?? ''}`;
    const last = segments.at(-1);
    const current = last?.step === step ? last : null;
    const target = current ?? { kind: KIND[l.intensityType] ?? 'other', start: clock, seconds: 0, meters: 0, avgHr: null, maxHr: null, step, hrTime: 0 };
    if (!current) segments.push(target);
    if (l.averageHR) {
      target.avgHr = ((target.avgHr ?? 0) * target.hrTime + l.averageHR * l.duration) / (target.hrTime + l.duration);
      target.hrTime += l.duration;
    }
    if (l.maxHR) target.maxHr = Math.max(target.maxHr ?? 0, l.maxHR);
    target.seconds += l.duration;
    target.meters += l.distance;
    clock += l.duration;
  }
  return segments.map(({ step: _s, hrTime: _h, ...s }) => ({ ...s, seconds: Math.round(s.seconds), meters: Math.round(s.meters), avgHr: s.avgHr === null ? null : Math.round(s.avgHr) }));
}

const column = (names: string[], test: RegExp) => names.findIndex((n) => test.test(n));

/** Garmin's per-second rows, as columns with names or as objects, kept every 5 seconds. Anything else gives no samples. */
export function readSamples(raw: unknown): HrSample[] {
  let names: string[] = [];
  let rows: unknown[][] = [];
  if (Array.isArray(raw) && raw.every((r) => r && typeof r === 'object' && !Array.isArray(r))) {
    names = Object.keys((raw[0] ?? {}) as object);
    rows = raw.map((r) => names.map((n) => (r as Record<string, unknown>)[n]));
  } else if (raw && typeof raw === 'object') {
    const o = raw as Record<string, unknown>;
    const header = Object.values(o).find((v) => Array.isArray(v) && v.every((x) => typeof x === 'string')) as string[] | undefined;
    const body = Object.values(o).find((v) => Array.isArray(v) && v.length > 0 && v.every(Array.isArray)) as unknown[][] | undefined;
    if (header && body) [names, rows] = [header, body];
  }
  const t = column(names, /elapsed|duration|^t$|sec/i);
  const hr = column(names, /heart|^hr$/i);
  const speed = column(names, /^(?!.*grade).*speed/i);
  if (t < 0) return [];
  const num = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? v : null);
  return rows
    .map((r) => ({ t: num(r[t]), hr: hr < 0 ? null : num(r[hr]), speed: speed < 0 ? null : num(r[speed]) }))
    .filter((s): s is HrSample => s.t !== null && Math.round(s.t) % SAMPLE_EVERY_S === 0)
    .map((s) => ({ ...s, t: Math.round(s.t) }));
}

/** Average heart rate of a rep once its first 2 minutes of ramp are over; null for a rep that short. */
export function steadyHr(samples: HrSample[], start: number, end: number): number | null {
  const hr = mean(samples.filter((s) => s.t >= start + RAMP_S && s.t < end).map((s) => s.hr));
  return hr === null ? null : Math.round(hr);
}

/** Minutes spent above a heart rate. */
export function minutesAbove(samples: HrSample[], ceiling: number): number {
  if (samples.length < 2) return 0;
  const step = samples[1]!.t - samples[0]!.t;
  return (samples.filter((s) => (s.hr ?? 0) > ceiling).length * step) / 60;
}

/** Seconds per km while within 3 bpm of `hr`, after the first 10 minutes; null when the run never settled there. */
export function paceAtHr(samples: HrSample[], hr: number): number | null {
  const paces = samples
    .filter((s) => s.t >= SETTLE_S && s.hr !== null && Math.abs(s.hr - hr) <= HR_BAND && (s.speed ?? 0) > 0)
    .map((s) => 1000 / s.speed!)
    .sort((a, b) => a - b);
  return paces.length ? Math.round(paces[Math.floor(paces.length / 2)]!) : null;
}
