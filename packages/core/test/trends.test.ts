import { describe, expect, it } from 'vitest';
import { bedtimeSpread, nightsInRange, weekChange } from '../src/trends';

describe('weekChange', () => {
  it('is the last 7 days average minus the 7 before, skipping missing days', () => {
    const before = [50, 50, 50, 50, 50, 50, 50];
    const last = [60, null, 60, 60, 60, 60, 60];
    expect(weekChange([...before, ...last])).toBe(10);
  });

  it('is null when a week has no data', () => {
    expect(weekChange([null, null, null, null, null, null, null, 60, 60, 60, 60, 60, 60, 60])).toBeNull();
    expect(weekChange([60, 60])).toBeNull();
  });
});

describe('nightsInRange', () => {
  it('counts nights inside their own range, edges included, out of nights with data', () => {
    expect(nightsInRange([
      { value: 60, low: 50, high: 70 },
      { value: 50, low: 50, high: 70 },
      { value: 71, low: 50, high: 70 },
      { value: null, low: 50, high: 70 },
      { value: 60, low: null, high: null },
    ])).toEqual({ inRange: 2, nights: 3 });
  });
});

describe('bedtimeSpread', () => {
  it('orders bedtimes across midnight: 23:50 is earlier than 00:40', () => {
    expect(bedtimeSpread(['00:40', '23:50', '02:10', null])).toEqual({ earliest: '23:50', latest: '02:10' });
  });

  it('is null without bedtimes', () => {
    expect(bedtimeSpread([null])).toBeNull();
  });
});
