import type { HourForecast } from '@panel/core';
import { writeSetting } from '../db/profile';

// Montevideo; the forecast only needs the city. A week ahead, so the coach can talk about the weekend.
const FIELDS = 'temperature_2m,dew_point_2m,apparent_temperature,precipitation_probability,precipitation,wind_speed_10m,wind_gusts_10m,weather_code';
const FORECAST_URL = `https://api.open-meteo.com/v1/forecast?latitude=-34.9&longitude=-56.16&hourly=${FIELDS}&timezone=America%2FMontevideo&forecast_days=7`;

// WMO weather codes 95 to 99 are thunderstorms.
const STORM_FROM = 95;

type Hourly = {
  time: string[];
  temperature_2m: number[];
  dew_point_2m: number[];
  apparent_temperature: number[];
  precipitation_probability: (number | null)[];
  precipitation?: number[];
  wind_speed_10m: number[];
  wind_gusts_10m?: number[];
  weather_code: number[];
};

export async function syncWeather(db: D1Database, fetcher: typeof fetch = fetch): Promise<number> {
  const response = await fetcher(FORECAST_URL);
  if (!response.ok) throw new Error(`Open-Meteo: HTTP ${response.status}`);
  const { hourly: h } = (await response.json()) as { hourly: Hourly };
  const hours: HourForecast[] = h.time.map((time, i) => ({
    time,
    tempC: h.temperature_2m[i]!,
    dewC: h.dew_point_2m[i]!,
    feelsC: h.apparent_temperature[i]!,
    precipProb: h.precipitation_probability[i] ?? 0,
    windKmh: h.wind_speed_10m[i]!,
    precipMm: h.precipitation?.[i],
    gustKmh: h.wind_gusts_10m?.[i],
    storm: h.weather_code[i]! >= STORM_FROM,
  }));
  await writeSetting(db, 'forecast', hours);
  return hours.length;
}
