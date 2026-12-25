// Which notice is due at each sync. One at a time: the push carries nothing and the phone reads only the latest.
import { addDays, bedtimeReminder, recoveryAlerts, targetBedtime, type RecoveryAlert, type TodayView } from '@panel/core';
import { claimNotice, noticeSentSince, type Notice } from '../db/push';
import { sleepGoals } from '../db/sleep-goals';
import { buildToday } from '../views/today';
import { deliver } from './deliver';
import { sendWeatherNotice } from './notify';
import type { VapidKeys } from './vapid';

export type LocalNow = { date: string; time: string };
export type NoticeKind = 'bedtime' | 'weather' | 'recovery';

const WEATHER_HOUR = '20';
const ALERTS_FROM = '08:00';
const ALERTS_UNTIL = '21:00';
/** The same signal lasts for days; once a week is enough. */
const RECOVERY_REST_DAYS = 6;

/** Sends the first notice that is due and returns which one it was. */
export async function sendDueNotice(db: D1Database, keys: VapidKeys, now: LocalNow, fetcher: typeof fetch = fetch): Promise<NoticeKind | null> {
  if (await sendBedtime(db, keys, now, fetcher)) return 'bedtime';
  if (now.time.startsWith(WEATHER_HOUR) && (await sendWeatherNotice(db, keys, now.date, fetcher))) return 'weather';
  if (await sendRecovery(db, keys, now, fetcher)) return 'recovery';
  return null;
}

async function sendBedtime(db: D1Database, keys: VapidKeys, now: LocalNow, fetcher: typeof fetch): Promise<boolean> {
  const bedtime = targetBedtime(await sleepGoals(db));
  const left = bedtime && bedtimeReminder(bedtime, now.time);
  if (!left) return false;
  // Before noon it is still the night that began the day before.
  const night = now.time < '12:00' ? addDays(now.date, -1) : now.date;
  if (!(await claimNotice(db, 'bedtime', night))) return false;
  await deliver(db, keys, { title: 'Hora de soltar el celular', body: `En ${left} min es tu hora de acostarte (${bedtime}).`, url: '/sueno' }, fetcher);
  return true;
}

async function sendRecovery(db: D1Database, keys: VapidKeys, now: LocalNow, fetcher: typeof fetch): Promise<boolean> {
  if (now.time < ALERTS_FROM || now.time >= ALERTS_UNTIL) return false;
  if (await noticeSentSince(db, 'recovery', addDays(now.date, -RECOVERY_REST_DAYS))) return false;
  const today = await buildToday(db, now.date);
  const notice = today.sync.hasToday ? recoveryNotice(today) : null;
  if (!notice || !(await claimNotice(db, 'recovery', now.date))) return false;
  await deliver(db, keys, notice, fetcher);
  return true;
}

function recoveryNotice({ widgets, history }: TodayView): Notice | null {
  const alerts = recoveryAlerts({ hrvWeekly: widgets.hrvWeekly, hrvRange: widgets.hrvRange, loadRatio: widgets.loadRatio, sleepScores: history.map((d) => d.sleepScore) });
  if (!alerts.length) return null;
  const words: Record<RecoveryAlert, { title: string; body: string }> = {
    hrv: { title: 'HRV por debajo de tu rango', body: `El promedio de la semana es ${widgets.hrvWeekly} ms y tu rango es ${widgets.hrvRange?.join('–')}.` },
    sleep: { title: 'Tres noches cortas o cortadas', body: 'Tres noches seguidas con puntaje menor a 60.' },
    load: { title: 'Carga más alta que de costumbre', body: `La de esta semana es ${widgets.loadRatio?.toFixed(1).replace('.', ',')} veces la habitual.` },
  };
  const titles = ['', '', 'Dos señales para mirar', 'Tres señales para mirar'];
  return { title: alerts.length === 1 ? words[alerts[0]!].title : titles[alerts.length]!, body: alerts.map((a) => words[a].body).join(' '), url: '/' };
}
