import { parseDuration } from './duration';
import type { EasyPace, RunStep, Surface } from './plan';

function part(step: Exclude<RunStep, { kind: 'repeat' }>, surface: Surface): string {
  const amount = step.km !== undefined ? `${String(step.km).replace('.', ',')} km` : step.minutes !== undefined ? `${String(step.minutes).replace('.', ',')}'` : '';
  const what = step.kind === 'recover' ? (step.note ?? 'recuperación') : step.note && step.kind === 'run' && !step.hr && !step.pace ? step.note : '';
  const target = [
    surface === 'street' && step.pace ? `${step.pace[0]}–${step.pace[1]}/km` : '',
    step.hr ? `FC ${step.hr[0]}–${step.hr[1]}` : '',
  ].filter(Boolean).join(' · ');
  const note = step.kind === 'run' && step.note && (step.hr || step.pace) ? ` (${step.note})` : '';
  return [amount, what, target].filter(Boolean).join(' ') + note;
}

/** Short pre-run version: one line per step, repeats as "N × (...)". */
export function stepLines(steps: RunStep[], surface: Surface): string[] {
  return steps.map((s) =>
    s.kind === 'repeat' ? `${s.times} × (${s.steps.map((x) => (x.kind === 'repeat' ? '' : part(x, surface))).join(' + ')})` : part(s, surface),
  );
}

/** Total minutes when every step is timed; null if any step is a distance. */
export function totalMinutes(steps: RunStep[]): number | null {
  let total = 0;
  for (const s of steps) {
    if (s.kind === 'repeat') {
      const inner = totalMinutes(s.steps);
      if (inner === null) return null;
      total += inner * s.times;
    } else if (s.minutes !== undefined) total += s.minutes;
    else return null;
  }
  return total;
}

const middle = (a: number, b: number) => (a + b) / 2;

/** About how many km the steps add up to: minutes count at the step's own pace or, without one, at the easy pace. Null when it cannot be told. */
export function plannedKm(steps: RunStep[], easy: EasyPace | undefined): number | null {
  if (steps.length === 0) return null;
  let total = 0;
  for (const s of steps) {
    if (s.kind === 'repeat') {
      const inner = plannedKm(s.steps, easy);
      if (inner === null) return null;
      total += inner * s.times;
    } else if (s.km !== undefined) total += s.km;
    else {
      const secPerKm = s.pace ? middle(parseDuration(s.pace[0])!, parseDuration(s.pace[1])!) : easy && middle(easy.fast, easy.slow);
      if (!secPerKm || s.minutes === undefined) return null;
      total += (s.minutes * 60) / secPerKm;
    }
  }
  return total;
}
