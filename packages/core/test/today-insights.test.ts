import { describe, expect, it } from 'vitest';
import { averageSplit, daysUntil, kgChange, nextRace, weekTotals } from '../src/today-insights';

describe('daysUntil', () => {
  it('counts whole days, zero on the day itself', () => {
    expect(daysUntil('2030-03-06', '2030-04-05')).toBe(30);
    expect(daysUntil('2030-03-06', '2030-03-06')).toBe(0);
    expect(daysUntil('2030-03-06', '2030-03-01')).toBe(-5);
  });
});

describe('averageSplit', () => {
  it('averages the value on days whose key is at or above the threshold, and below it', () => {
    const nights = [{ key: 85, value: 70 }, { key: 80, value: 60 }, { key: 60, value: 40 }, { key: null, value: 99 }, { key: 70, value: null }];
    expect(averageSplit(nights, 80)).toEqual({ above: 65, below: 40, aboveCount: 2, belowCount: 1 });
  });

  it('is null on a side without days', () => {
    expect(averageSplit([{ key: 90, value: 50 }], 80)).toEqual({ above: 50, below: null, aboveCount: 1, belowCount: 0 });
  });
});

describe('kgChange', () => {
  const series = [{ date: '2030-01-20', kg: 80 }, { date: '2030-02-04', kg: 79 }, { date: '2030-03-05', kg: 77.5 }];

  it('compares the latest weight with the last one at least N days older', () => {
    expect(kgChange(series, 30)).toBe(-2.5);
  });

  it('is null without an old enough weight', () => {
    expect(kgChange(series, 60)).toBeNull();
    expect(kgChange([], 30)).toBeNull();
  });
});

describe('weekTotals', () => {
  it('adds the km run and counts planned and done runs', () => {
    const days = [
      { status: 'done' as const, km: 8 }, { status: null, km: 0 }, { status: 'missed' as const, km: 0 },
      { status: 'planned' as const, km: 0 }, { status: null, km: 3.5 },
    ];
    expect(weekTotals(days)).toEqual({ km: 11.5, done: 1, planned: 3, extra: 1 });
  });
});

describe('nextRace', () => {
  const race = (id: number, date: string | null) => ({ id, kind: 'race' as const, date });
  it('is the closest race from today on', () => {
    expect(nextRace([race(1, '2030-09-01'), race(2, '2030-03-01'), race(3, '2030-05-01'), { id: 4, kind: 'wake' as const, date: null }], '2030-03-06')?.id).toBe(3);
  });
  it('counts a race today, and is null without one ahead', () => {
    expect(nextRace([race(1, '2030-03-06')], '2030-03-06')?.id).toBe(1);
    expect(nextRace([race(1, '2030-03-01'), race(2, null)], '2030-03-06')).toBeNull();
  });
});

describe('weekTotals extra runs', () => {
  it('counts a run outside the plan apart', () => {
    const days = [{ status: 'planned' as const, km: 0 }, { status: null, km: 5.4 }, { status: 'missed' as const, km: 0 }];
    expect(weekTotals(days).extra).toBe(1);
  });
});
