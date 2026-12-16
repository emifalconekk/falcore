import { describe, expect, it } from 'vitest';
import { bestRunWindow, forecastByDay, type HourForecast } from '../src/best-hour';

const hour = (h: number, tempC: number, dewC: number, extra: Partial<HourForecast> = {}): HourForecast => ({
  time: `2030-03-07T${String(h).padStart(2, '0')}:00`, tempC, dewC, precipProb: 0, feelsC: tempC, windKmh: 10, storm: false, ...extra,
});

describe('bestRunWindow with dew point', () => {
  it('prefers a slightly warmer hour when the air is much drier', () => {
    expect(bestRunWindow([hour(7, 20, 19), hour(21, 22, 12)])?.time).toBe('2030-03-07T21:00');
  });

  it('never picks an hour with a storm when there is another', () => {
    expect(bestRunWindow([hour(7, 15, 10, { storm: true }), hour(21, 24, 18)])?.time).toBe('2030-03-07T21:00');
  });
});

describe('forecastByDay', () => {
  it('groups the stored hours by day, each with its best hour', () => {
    const tomorrow = (h: number, t: number) => ({ ...hour(h, t, 10), time: `2030-03-08T${String(h).padStart(2, '0')}:00` });
    const days = forecastByDay([hour(7, 18, 10), hour(21, 20, 10), tomorrow(7, 25), tomorrow(20, 21)]);
    expect(days.map((d) => [d.date, d.hours.length, d.best?.time])).toEqual([
      ['2030-03-07', 2, '2030-03-07T07:00'],
      ['2030-03-08', 2, '2030-03-08T20:00'],
    ]);
  });
});
