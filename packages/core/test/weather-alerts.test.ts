import { describe, expect, it } from 'vitest';
import type { HourForecast } from '../src/best-hour';
import { alertHours, alertsByDay, weatherAlerts } from '../src/weather-alerts';

const hour = (time: string, over: Partial<HourForecast> = {}): HourForecast => ({
  time: `2030-03-06T${time}`, tempC: 20, precipProb: 0, dewC: 12, feelsC: 20, windKmh: 10, gustKmh: 20, precipMm: 0, storm: false, ...over,
});
const day = (over: Partial<HourForecast> = {}, at = '12:00') => ['06:00', '09:00', '12:00', '15:00', '18:00', '21:00'].map((t) => hour(t, t === at ? over : {}));

describe('weatherAlerts', () => {
  it('a mild day has no alerts', () => {
    expect(weatherAlerts(day())).toEqual([]);
  });

  it('heat only when the dew point is 18 °C or more every hour of the day', () => {
    expect(weatherAlerts(day({ dewC: 22 }))).toEqual([]);
    expect(weatherAlerts(day().map((h) => ({ ...h, dewC: 18 })))).toEqual(['heat']);
  });

  it('a storm, heavy rain, strong gusts or cold, each from one hour', () => {
    expect(weatherAlerts(day({ storm: true }))).toEqual(['storm']);
    expect(weatherAlerts(day({ precipMm: 4 }))).toEqual([]);
    expect(weatherAlerts(day({ precipMm: 4.5 }))).toEqual(['rain']);
    expect(weatherAlerts(day({ gustKmh: 40 }))).toEqual([]);
    expect(weatherAlerts(day({ gustKmh: 45 }))).toEqual(['wind']);
    expect(weatherAlerts(day({ feelsC: 1 }))).toEqual(['cold']);
  });

  it('the night hours, when nobody trains, do not count for storm, rain, wind or cold', () => {
    expect(weatherAlerts([...day(), hour('03:00', { feelsC: -1, storm: true })])).toEqual([]);
  });

  it('several causes at once, in a fixed order', () => {
    expect(weatherAlerts(day({ storm: true, precipMm: 10, gustKmh: 60 }))).toEqual(['storm', 'rain', 'wind']);
  });
});

describe('alertsByDay', () => {
  it('groups the forecast by date', () => {
    const hours = [...day({ storm: true }), { ...hour('12:00'), time: '2030-03-07T12:00' }];
    expect(alertsByDay(hours)).toEqual({ '2030-03-06': ['storm'], '2030-03-07': [] });
  });
});

describe('alertHours', () => {
  it('the first and last training hour a cause applies, none for heat (it is all day)', () => {
    const hours = day({ storm: true }, '15:00').map((h) => (h.time.endsWith('18:00') ? { ...h, storm: true } : h));
    expect(alertHours(hours, 'storm')).toEqual({ from: 15, to: 18 });
    expect(alertHours(hours, 'heat')).toBeNull();
  });
});
