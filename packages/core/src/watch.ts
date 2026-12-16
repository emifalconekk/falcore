// A session's steps in the Garmin workout format (one level of repeats, targets per step).
import type { Range, RunStep } from './plan';
import { zoneOf, type ZoneFloors } from './training';

/** The athlete's zones, so the watch alarms on a whole zone instead of the plan's narrower window. */
export type WatchZones = { floors: ZoneFloors; maxHr: number };

type Target = { type: 'none' } | { type: 'pace'; min: string; max: string } | { type: 'heart_rate'; min: number; max: number };
export type WatchStep = { type: 'warmup' | 'interval' | 'recovery' | 'cooldown'; seconds?: number; meters?: number; target: Target; note?: string };
export type WatchRepeat = { type: 'repeat'; iterations: number; steps: WatchStep[] };

type Simple = Exclude<RunStep, { kind: 'repeat' }>;

/** From the floor of the zone the window starts in to the top of the zone it ends in. */
function zoneSpan(hr: Range, zones: WatchZones): Range {
  const low = zoneOf(hr[0], zones.floors);
  const high = zoneOf(hr[1], zones.floors);
  return [low === 1 ? hr[0] : zones.floors[low - 2]!, high === 5 ? zones.maxHr : zones.floors[high - 1]! - 1];
}

function watchStep(step: Simple, type: WatchStep['type'], zones?: WatchZones): WatchStep {
  const length = step.minutes !== undefined ? { seconds: Math.round(step.minutes * 60) } : step.km !== undefined ? { meters: Math.round(step.km * 1000) } : {};
  const notes = step.note ? [step.note] : [];
  let target: Target = { type: 'none' };
  // Garmin reads a pace range from slow to fast as min..max in m:ss per km.
  if (step.pace) target = { type: 'pace', min: step.pace[1], max: step.pace[0] };
  else if (step.hr) {
    const [min, max] = zones ? zoneSpan(step.hr, zones) : step.hr;
    if (min !== step.hr[0] || max !== step.hr[1]) notes.push(`apuntá a ${step.hr[0]}–${step.hr[1]}`);
    target = { type: 'heart_rate', min, max };
  }
  return { type, ...length, target, ...(notes.length ? { note: notes.join(', ') } : {}) };
}

function flatType(step: Simple, index: number, count: number): WatchStep['type'] {
  if (step.kind === 'recover') return index === 0 ? 'warmup' : index === count - 1 ? 'cooldown' : 'recovery';
  return count > 1 && index === 0 && step.note?.includes('calentamiento') ? 'warmup' : 'interval';
}

/** Without zones the watch alarms on the plan's own window. */
export function watchSteps(steps: RunStep[], zones?: WatchZones): (WatchStep | WatchRepeat)[] {
  return steps.map((step, i) =>
    step.kind === 'repeat'
      ? {
          type: 'repeat',
          iterations: step.times,
          steps: step.steps.map((inner) => {
            if (inner.kind === 'repeat') throw new Error('nested repeats are not supported on the watch');
            return watchStep(inner, inner.kind === 'recover' ? 'recovery' : 'interval', zones);
          }),
        }
      : watchStep(step, flatType(step, i, steps.length), zones),
  );
}
