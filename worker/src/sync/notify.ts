// The 20:00 notice when tomorrow's run has a weather alert.
import { addDays, alertHours, alertsByDay, type HourForecast, type WeatherAlert } from '@panel/core';
import { readSetting } from '../db/profile';
import { claimNotice, type Notice } from '../db/push';
import { deliver } from './deliver';
import { planBetween } from '../db/queries';
import type { VapidKeys } from './vapid';

export type { VapidKeys };

const NAME: Record<WeatherAlert, string> = { heat: 'calor', storm: 'tormenta eléctrica', rain: 'lluvia fuerte', wind: 'viento fuerte', cold: 'frío' };

const capital = (s: string) => s[0]!.toUpperCase() + s.slice(1);

function causeLine(alert: WeatherAlert, hours: HourForecast[]): string {
  const at = alertHours(hours, alert);
  if (!at) return `${capital(NAME[alert])} todo el día`;
  return at.from === at.to ? `${capital(NAME[alert])} a las ${at.from} h` : `${capital(NAME[alert])} de ${at.from} a ${at.to} h`;
}

/** Tomorrow's alert on a planned run, as a notice; null when there is nothing to warn about. */
export async function weatherNotice(db: D1Database, today: string): Promise<Notice | null> {
  const tomorrow = addDays(today, 1);
  const [plan, forecast] = await Promise.all([planBetween(db, tomorrow, tomorrow), readSetting<HourForecast[]>(db, 'forecast')]);
  if (!plan.some((p) => p.status === 'planned')) return null;
  const alerts = alertsByDay(forecast ?? [])[tomorrow] ?? [];
  if (!alerts.length) return null;
  const hours = (forecast ?? []).filter((h) => h.time.startsWith(tomorrow));
  return {
    title: `Mañana: ${alerts.map((a) => NAME[a]).join(', ')}`,
    body: `${alerts.map((a) => causeLine(a, hours)).join('. ')}. Tocá para pasarlo a cinta o moverlo.`,
    url: '/',
  };
}

/** Sends tomorrow's notice to every phone, once a day; returns how many phones got it. */
export async function sendWeatherNotice(db: D1Database, keys: VapidKeys, today: string, fetcher: typeof fetch = fetch): Promise<number> {
  const notice = await weatherNotice(db, today);
  if (!notice || !(await claimNotice(db, 'weather', today))) return 0;
  return deliver(db, keys, notice, fetcher);
}
