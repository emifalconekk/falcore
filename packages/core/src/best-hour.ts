// Coach heat rule: run early or after 19:30, never midday; prefer cool, dry air and no rain or storms.
/** Dew point, feels-like, wind, storm, rain mm and gusts are missing in forecasts stored before they were synced. */
export type HourForecast = {
  time: string; tempC: number; precipProb: number; dewC?: number; feelsC?: number; windKmh?: number; storm?: boolean; precipMm?: number; gustKmh?: number;
};
export type ForecastDay = { date: string; hours: HourForecast[]; best: HourForecast | null };

const RAIN_LIKELY = 50;

function allowed(time: string): boolean {
  const [h, m] = time.slice(11, 16).split(':').map(Number) as [number, number];
  const minutes = h * 60 + m;
  return (minutes >= 6 * 60 && minutes <= 9 * 60) || (minutes >= 19 * 60 + 30 && minutes <= 23 * 60);
}

/** Runners' rule of thumb: temperature plus dew point; humid air feels hotter at the same temperature. */
function heat(h: HourForecast): number {
  return h.tempC + (h.dewC ?? h.tempC);
}

/** Narrows to the hours that avoid `bad`, unless that leaves none. */
function avoiding(hours: HourForecast[], bad: (h: HourForecast) => boolean): HourForecast[] {
  const good = hours.filter((h) => !bad(h));
  return good.length > 0 ? good : hours;
}

export function bestRunWindow(hours: HourForecast[]): HourForecast | null {
  const pool = avoiding(avoiding(hours.filter((h) => allowed(h.time)), (h) => h.storm === true), (h) => h.precipProb >= RAIN_LIKELY);
  return pool.reduce<HourForecast | null>((best, h) => (best === null || heat(h) < heat(best) ? h : best), null);
}

export function forecastByDay(hours: HourForecast[]): ForecastDay[] {
  const dates = [...new Set(hours.map((h) => h.time.slice(0, 10)))];
  return dates.map((date) => {
    const day = hours.filter((h) => h.time.startsWith(date));
    return { date, hours: day, best: bestRunWindow(day) };
  });
}
