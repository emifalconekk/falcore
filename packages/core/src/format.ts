// How the panel writes numbers, times and dates, in Spanish.
const LOCALE = 'es-UY';
const DAYS = ['Domingo', 'Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado'];
const MONTHS = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'set', 'oct', 'nov', 'dic'];

const noon = (date: string) => new Date(`${date}T12:00:00Z`);

export function num(value: number, decimals = 0): string {
  return value.toLocaleString(LOCALE, { minimumFractionDigits: decimals, maximumFractionDigits: decimals });
}

/** 13 km, 13,5 km: decimals only when there are any. */
export function km(value: number): string {
  return `${num(value, value % 1 ? 1 : 0)} km`;
}

export function clock(seconds: number): string {
  const total = Math.round(seconds);
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = String(total % 60).padStart(2, '0');
  return h ? `${h}:${String(m).padStart(2, '0')}:${s}` : `${m}:${s}`;
}

export function hoursMinutes(hours: number): string {
  const total = Math.round(hours * 60);
  return `${Math.floor(total / 60)} h ${String(total % 60).padStart(2, '0')}`;
}

export const weekdayName = (date: string): string => DAYS[noon(date).getUTCDay()]!;

export const weekdayShort = (date: string): string => ['D', 'L', 'M', 'M', 'J', 'V', 'S'][noon(date).getUTCDay()]!;

export function shortDate(date: string): string {
  return `${noon(date).getUTCDate()} ${MONTHS[noon(date).getUTCMonth()]}`;
}

export const longDate = (date: string): string => `${weekdayName(date)} ${shortDate(date)}`;

/** "jue 7 mar": weekday and date, short. */
export const dayAndDate = (date: string): string => `${weekdayName(date).slice(0, 3).toLowerCase()} ${shortDate(date)}`;

export const KIND_LABEL = { quality: 'Calidad', long: 'Larga', easy: 'Suave', test: 'Test' } as const;
