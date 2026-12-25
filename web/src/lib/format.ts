import { clock, num, shortDate } from '@panel/core';

export { clock, dayAndDate, hoursMinutes, km, longDate, num, shortDate, weekdayShort } from '@panel/core';

/** Heart rate, HRV, scores, load: whole numbers, as Garmin shows them. */
export function whole(value: number): string {
  return num(Math.round(value));
}

export function pace(secPerKm: number): string {
  return `${clock(secPerKm)}/km`;
}

/** Today's date in Uruguay (UTC−3), as the panel counts days. */
export const todayDate = () => new Date(Date.now() - 3 * 3_600_000).toISOString().slice(0, 10);

/** A chart's right edge: the date of its last point, or "hoy" when that is today. */
export const endLabel = (labels: string[]) => (labels.at(-1) === shortDate(todayDate()) ? 'hoy' : labels.at(-1) ?? '');

export function monthName(month: number): string {
  return ['Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio', 'Julio', 'Agosto', 'Setiembre', 'Octubre', 'Noviembre', 'Diciembre'][month]!;
}

export function sinceText(iso: string | null, now = Date.now()): string {
  if (!iso) return 'sin sincronizar';
  const minutes = Math.max(0, Math.round((now - Date.parse(iso)) / 60000));
  if (minutes < 60) return `${minutes} min`;
  const hours = Math.round(minutes / 60);
  return hours < 48 ? `${hours} h` : `${Math.round(hours / 24)} días`;
}
