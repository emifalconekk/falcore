import { describe, expect, it } from 'vitest';
import { FEEL_NAMES, feelFromGarmin, rpeFromGarmin } from '../src';

describe('what the athlete logs on the watch after a run', () => {
  it('the five faces go from 1 to 5', () => {
    expect([0, 25, 50, 75, 100].map(feelFromGarmin)).toEqual([1, 2, 3, 4, 5]);
    expect(FEEL_NAMES[feelFromGarmin(25)! - 1]).toBe('Mala');
  });

  it('the effort goes from 1 to 10', () => {
    expect([10, 80, 100].map(rpeFromGarmin)).toEqual([1, 8, 10]);
  });

  it('nothing logged, or something that is not a reading, is null', () => {
    for (const nothing of [undefined, null, 'x', -5, 130]) {
      expect(feelFromGarmin(nothing)).toBeNull();
      expect(rpeFromGarmin(nothing)).toBeNull();
    }
    expect(rpeFromGarmin(0)).toBeNull();
  });
});
