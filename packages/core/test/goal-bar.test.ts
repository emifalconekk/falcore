import { describe, expect, it } from 'vitest';
import { goalBar, goalPace } from '../src/race-goal';

describe('goal bar', () => {
  it('measures what is left to improve, from the mark when the goal was set', () => {
    expect(goalBar(1500, 1462, 1315)).toBeCloseTo(0.205, 2);
  });

  it('is empty when you got slower and full once you reach the target', () => {
    expect(goalBar(1500, 1520, 1315)).toBe(0);
    expect(goalBar(1500, 1300, 1315)).toBe(1);
  });
});

describe('goal pace', () => {
  it('green when the trend gets there with time to spare, yellow when just in time, red when it does not', () => {
    expect(goalPace('2031-01-01', '2031-03-01')).toBe('green');
    expect(goalPace('2031-02-20', '2031-03-01')).toBe('yellow');
    expect(goalPace('2031-03-10', '2031-03-01')).toBe('red');
    expect(goalPace(null, '2031-03-01')).toBe('red');
  });

  it('without a race date, getting there at all is enough', () => {
    expect(goalPace('2031-03-10', null)).toBe('green');
  });
});
