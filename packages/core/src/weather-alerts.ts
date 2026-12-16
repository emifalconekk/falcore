// Weather alerts for training, computed from the hourly forecast: no AI, no cost.
import type { HourForecast } from './best-hour';

export type WeatherAlert = 'heat' | 'storm' | 'rain' | 'wind' | 'cold';

const HEAT_DEW_C = 18;
const HEAVY_RAIN_MM = 4;
const STRONG_GUST_KMH = 40;
const COLD_FEELS_C = 2;
// Storm, rain, wind and cold count only in the hours anyone would train.
const FIRST_HOUR = 6;
const LAST_HOUR = 22;

const awake = (h: HourForecast) => {
  const hour = Number(h.time.slice(11, 13));
  return hour >= FIRST_HOUR && hour <= LAST_HOUR;
};

export function weatherAlerts(hours: HourForecast[]): WeatherAlert[] {
  const day = hours.filter(awake);
  const withDew = hours.filter((h) => h.dewC !== undefined);
  const checks: [WeatherAlert, boolean][] = [
    ['heat', withDew.length > 0 && withDew.length === hours.length && withDew.every((h) => h.dewC! >= HEAT_DEW_C)],
    ['storm', day.some((h) => h.storm === true)],
    ['rain', day.some((h) => (h.precipMm ?? 0) > HEAVY_RAIN_MM)],
    ['wind', day.some((h) => (h.gustKmh ?? 0) > STRONG_GUST_KMH)],
    ['cold', day.some((h) => h.feelsC !== undefined && h.feelsC < COLD_FEELS_C)],
  ];
  return checks.filter(([, on]) => on).map(([alert]) => alert);
}

export function alertsByDay(hours: HourForecast[]): Record<string, WeatherAlert[]> {
  const dates = [...new Set(hours.map((h) => h.time.slice(0, 10)))];
  return Object.fromEntries(dates.map((date) => [date, weatherAlerts(hours.filter((h) => h.time.startsWith(date)))]));
}
