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

/** The causes judged hour by hour; heat looks at the whole day instead. */
const BY_HOUR: Record<Exclude<WeatherAlert, 'heat'>, (h: HourForecast) => boolean> = {
  storm: (h) => h.storm === true,
  rain: (h) => (h.precipMm ?? 0) > HEAVY_RAIN_MM,
  wind: (h) => (h.gustKmh ?? 0) > STRONG_GUST_KMH,
  cold: (h) => h.feelsC !== undefined && h.feelsC < COLD_FEELS_C,
};

function hot(hours: HourForecast[]): boolean {
  const withDew = hours.filter((h) => h.dewC !== undefined);
  return withDew.length > 0 && withDew.length === hours.length && withDew.every((h) => h.dewC! >= HEAT_DEW_C);
}

export function weatherAlerts(hours: HourForecast[]): WeatherAlert[] {
  const day = hours.filter(awake);
  const hourly = (Object.keys(BY_HOUR) as (keyof typeof BY_HOUR)[]).filter((a) => day.some(BY_HOUR[a]));
  return [...(hot(hours) ? (['heat'] as const) : []), ...hourly];
}

/** The first and last training hour a cause applies on that day; null for heat, which is all day. */
export function alertHours(hours: HourForecast[], alert: WeatherAlert): { from: number; to: number } | null {
  if (alert === 'heat') return null;
  const at = hours.filter(awake).filter(BY_HOUR[alert]).map((h) => Number(h.time.slice(11, 13)));
  return at.length ? { from: Math.min(...at), to: Math.max(...at) } : null;
}

export function alertsByDay(hours: HourForecast[]): Record<string, WeatherAlert[]> {
  const dates = [...new Set(hours.map((h) => h.time.slice(0, 10)))];
  return Object.fromEntries(dates.map((date) => [date, weatherAlerts(hours.filter((h) => h.time.startsWith(date)))]));
}
