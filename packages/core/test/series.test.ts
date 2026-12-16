import { describe, expect, it } from 'vitest';
import { periodSeries } from '../src/series';

const TODAY = '2030-03-06'; // a Wednesday

describe('periodSeries', () => {
  it('gives one point per day for the last 7 days, with gaps for missing days', () => {
    const points = periodSeries([{ date: '2030-02-28', value: 50 }, { date: '2030-03-01', value: 52 }, { date: TODAY, value: 60 }], { period: 'week', today: TODAY, firstDate: '2030-01-01', combine: 'mean' });
    expect(points.map((p) => p.date)).toEqual(['2030-02-28', '2030-03-01', '2030-03-02', '2030-03-03', '2030-03-04', '2030-03-05', TODAY]);
    expect(points.map((p) => p.value)).toEqual([50, 52, null, null, null, null, 60]);
  });

  it('gives 30 daily points for the month, and counts a missing day as zero when adding up', () => {
    const points = periodSeries([{ date: TODAY, value: 8 }, { date: TODAY, value: 5 }], { period: 'month', today: TODAY, firstDate: '2030-01-01', combine: 'sum' });
    expect(points).toHaveLength(30);
    expect(points[0]).toMatchObject({ date: '2030-02-05', value: 0 });
    expect(points.at(-1)).toMatchObject({ date: TODAY, value: 13 });
  });

  it('groups the year by week, from Monday, averaging the days with data', () => {
    const points = periodSeries([{ date: '2030-03-04', value: 50 }, { date: '2030-03-05', value: 60 }, { date: '2030-02-26', value: 40 }], { period: 'year', today: TODAY, firstDate: '2020-01-01', combine: 'mean' });
    expect(points).toHaveLength(53);
    expect(points.at(-1)).toMatchObject({ date: '2030-03-04', value: 55 });
    expect(points.at(-2)).toMatchObject({ date: '2030-02-25', value: 40 });
    expect(points.at(-3)!.value).toBeNull();
  });

  it('adds up each week when the metric is a total', () => {
    const points = periodSeries([{ date: '2030-03-04', value: 8 }, { date: '2030-03-06', value: 5 }], { period: 'year', today: TODAY, firstDate: '2020-01-01', combine: 'sum' });
    expect(points.at(-1)!.value).toBe(13);
    expect(points[0]!.value).toBe(0);
  });

  it('starts the history at the first synced day', () => {
    const points = periodSeries([{ date: '2030-02-12', value: 45 }], { period: 'all', today: TODAY, firstDate: '2030-02-12', combine: 'mean' });
    expect(points.map((p) => p.date)).toEqual(['2030-02-11', '2030-02-18', '2030-02-25', '2030-03-04']);
    expect(points[0]!.value).toBe(45);
  });

  it('averages the band (low and high) with the value', () => {
    const points = periodSeries([{ date: '2030-03-04', value: 50, low: 40, high: 60 }, { date: '2030-03-05', value: 60, low: 44, high: 70 }], { period: 'year', today: TODAY, firstDate: null, combine: 'mean' });
    expect(points.at(-1)).toEqual({ date: '2030-03-04', value: 55, low: 42, high: 65 });
    expect(points.at(-2)).toEqual({ date: '2030-02-25', value: null, low: null, high: null });
  });

  it('has only the current week when nothing was synced yet', () => {
    expect(periodSeries([], { period: 'all', today: TODAY, firstDate: null, combine: 'mean' })).toEqual([{ date: '2030-03-04', value: null, low: null, high: null }]);
  });
});
