const LOCALE = 'es-UY';

export function num(value: number, decimals = 0): string {
  return value.toLocaleString(LOCALE, { minimumFractionDigits: decimals, maximumFractionDigits: decimals });
}

/** Heart rate, HRV, scores, load: whole numbers, as Garmin shows them. */
export function whole(value: number): string {
  return num(Math.round(value));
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

export function pace(secPerKm: number): string {
  return `${clock(secPerKm)}/km`;
}

export function hoursMinutes(hours: number): string {
  const total = Math.round(hours * 60);
  return `${Math.floor(total / 60)} h ${String(total % 60).padStart(2, '0')}`;
}

const DAYS = ['Domingo', 'Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado'];
const MONTHS = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'set', 'oct', 'nov', 'dic'];

export function longDate(date: string): string {
  const d = new Date(`${date}T12:00:00Z`);
  return `${DAYS[d.getUTCDay()]} ${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]}`;
}

/** Today's date in Uruguay (UTC−3), as the panel counts days. */
export const todayDate = () => new Date(Date.now() - 3 * 3_600_000).toISOString().slice(0, 10);

/** A chart's right edge: the date of its last point, or "hoy" when that is today. */
export const endLabel = (labels: string[]) => (labels.at(-1) === shortDate(todayDate()) ? 'hoy' : labels.at(-1) ?? '');

export function shortDate(date: string): string {
  const d = new Date(`${date}T12:00:00Z`);
  return `${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]}`;
}

export function weekdayShort(date: string): string {
  return ['D', 'L', 'M', 'M', 'J', 'V', 'S'][new Date(`${date}T12:00:00Z`).getUTCDay()]!;
}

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

/** "jue 7 mar": weekday and date, short. */
export function dayAndDate(date: string): string {
  return `${DAYS[new Date(`${date}T12:00:00Z`).getUTCDay()]!.slice(0, 3).toLowerCase()} ${shortDate(date)}`;
}
