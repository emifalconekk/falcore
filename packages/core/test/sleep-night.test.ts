import { describe, expect, it } from 'vitest';
import { bedtimeDeviation, normalRange } from '../src/sleep-night';

describe('normalRange', () => {
  it('is the middle 80 % of your recent values', () => {
    expect(normalRange([48, 49, 50, 50, 51, 51, 52, 52, 53, 60])).toEqual({ low: 49, high: 53 });
  });
  it('needs at least a week of values', () => {
    expect(normalRange([50, 51, 52, null, null, null])).toBeNull();
  });
});

describe('bedtimeDeviation', () => {
  it('is how many minutes, on average, you fall asleep away from your usual time', () => {
    expect(bedtimeDeviation(['23:30', '00:30', '00:00', null])).toBe(20);
  });
  it('is null without times', () => {
    expect(bedtimeDeviation([null])).toBeNull();
  });
});
