import { describe, expect, it } from 'vitest';
import { plannedKm } from '../src/steps';

const EASY = { fast: 350, slow: 370 }; // 6:00/km in the middle

describe('plannedKm', () => {
  it('adds the steps given in km', () => {
    expect(plannedKm([{ kind: 'run', km: 9 }], undefined)).toBe(9);
  });

  it('turns minutes into km: at the step\'s own pace, or at the easy pace', () => {
    expect(plannedKm([{ kind: 'run', minutes: 30, hr: [120, 140] }], EASY)).toBeCloseTo(5);
    expect(plannedKm([{ kind: 'run', minutes: 10, pace: ['4:50', '5:10'] }], EASY)).toBeCloseTo(2);
  });

  it('counts every repeat with its recovery', () => {
    const series = { kind: 'repeat' as const, times: 5, steps: [{ kind: 'run' as const, minutes: 5, pace: ['5:00', '5:00'] as const }, { kind: 'recover' as const, minutes: 6 }] };
    expect(plannedKm([series], EASY)).toBeCloseTo(10);
  });

  it('is null when there are no steps, or no pace to turn minutes into km', () => {
    expect(plannedKm([], EASY)).toBeNull();
    expect(plannedKm([{ kind: 'run', minutes: 30 }], undefined)).toBeNull();
  });
});
