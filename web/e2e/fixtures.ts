// Invented data with the API's shapes; the e2e tests run the built app against these.
import type { Page, Route } from '@playwright/test';

export const TODAY = '2030-03-06';

export const session = {
  id: 's1', date: TODAY, kind: 'quality', title: '5 × 3 min a ritmo 5K', status: 'planned', activityId: null,
  street: [{ kind: 'run', minutes: 10, note: 'trote' }, { kind: 'repeat', times: 5, steps: [{ kind: 'run', minutes: 3, pace: ['4:20', '4:30'] }, { kind: 'recover', minutes: 2 }] }],
  treadmill: [{ kind: 'run', minutes: 8, note: 'caminata 5 km/h' }, { kind: 'repeat', times: 5, steps: [{ kind: 'run', minutes: 3, hr: [170, 180] }, { kind: 'recover', minutes: 2 }] }],
};

const goals = [
  { id: 1, kind: 'race', label: '5K sub-22', date: '2030-05-01', distanceM: 5000, targetSec: 1320, surface: 'street', vdotNeeded: 44.6, vdotNow: 40.2, progress: 0.4 },
];

export const today = {
  date: TODAY, isSunday: false, sync: { lastAt: new Date().toISOString(), hasToday: true },
  widgets: { sleepScore: 74, sleepHours: 6.5, bodyBattery: 70, restingHr: 52, restingHrBaseline: 51, hrv: 60, hrvWeekly: 58, hrvRange: [50, 70], vdot: 40.2, loadRatio: 1.1, steps: 8400 },
  run: session, upcoming: { day: 'today', session, alerts: ['heat'], moveOptions: ['2030-03-07', '2030-03-09'] },
  gym: { name: 'Push', done: false }, bestHour: { time: '20:00', tempC: 21 },
  calories: { burned: 1500 }, goals, weeklySummary: null,
  // Two weeks: HRV climbs 52 → 65 inside 50–70, resting HR dips to 48 on day 10.
  week: [
    { date: '2030-03-04', kind: 'easy', status: 'done', km: 8 }, { date: '2030-03-05', kind: null, status: null, km: 0 },
    { date: TODAY, kind: 'quality', status: 'planned', km: 0 }, { date: '2030-03-07', kind: null, status: null, km: 5 },
    { date: '2030-03-08', kind: null, status: null, km: 0 }, { date: '2030-03-09', kind: 'long', status: 'planned', km: 0 },
    { date: '2030-03-10', kind: null, status: null, km: 0 },
  ],
  lastRun: { id: 'a0', date: '2030-03-05', name: 'Rodaje suave', km: 8, durationSec: 2880, paceSecPerKm: 360, avgHr: 141, load: 80, aerobicTe: 3.1, vdot: 40.5, threadId: null, analyzed: false, verdict: null },
  weight: [{ date: '2030-01-20', kg: 80 }, { date: '2030-02-03', kg: 79.2 }, { date: '2030-02-20', kg: 78.4 }, { date: '2030-03-05', kg: 77.5 }],
  history: Array.from({ length: 14 }, (_, i) => ({
    date: new Date(Date.UTC(2030, 2, 6 - 13 + i)).toISOString().slice(0, 10),
    sleepScore: i % 2 ? 66 : 84, sleepHours: 6.5 + (i % 3) * 0.4, bedtime: ['00:40', '23:50', '01:30'][i % 3]!,
    hrv: 52 + i, hrvLow: 50, hrvHigh: 70, restingHr: i === 10 ? 48 : 52, batteryHigh: i === 13 ? 70 : 70 + (i % 4) * 5, batteryLow: 15 + (i % 3) * 5, batteryCharged: i === 13 ? 68 : i % 2 ? 50 : 70, steps: 6000 + i * 200,
    // Even nights sleep well (score 84) and charge 70; odd ones score 66 and charge 50.
    deepHours: 1.2, remHours: 1.6, lightHours: 3.7, awakeHours: 0.3, wake: '07:30', calories: 2200 + (i % 4) * 100, caloriesActive: 500, hrvWeekly: 55 + i * 0.5,
  })),
};

const doneRun = { id: 'a4', date: '2030-03-04', sport: 'run', surface: 'street', name: 'Suave 8 km', distanceKm: 8.2 };
const calendarRuns: Record<string, object> = {
  [TODAY]: session,
  '2030-03-04': { ...session, id: 's0', date: '2030-03-04', kind: 'easy', title: 'Suave 45 min', status: 'done', activityId: 'a4' },
  '2030-03-02': { ...session, id: 's-1', date: '2030-03-02', kind: 'long', title: 'Larga 90 min', status: 'missed' },
};
const calendarGym: Record<string, string> = { '2030-03-05': 'Pierna', '2030-03-12': 'Pierna' };
const calendarAlerts: Record<string, string[]> = { [TODAY]: ['heat'], '2030-03-07': ['storm', 'wind'] };

export const calendar = Array.from({ length: 35 }, (_, i) => {
  const date = new Date(Date.UTC(2030, 2, 6 + i - 16)).toISOString().slice(0, 10);
  return {
    date, run: calendarRuns[date] ?? null, gym: calendarGym[date] ?? null,
    done: { runs: date === doneRun.date ? [doneRun] : [], gym: date === '2030-03-05' },
    alerts: calendarAlerts[date] ?? [], moveOptions: date === TODAY ? ['2030-03-09'] : [],
  };
});

export const sleepTraining = {
  hrv: {
    points: [{ date: '2030-03-01', score: 85, hrv: 68 }, { date: '2030-03-02', score: 72, hrv: 59 }, { date: '2030-03-03', score: 88, hrv: 70 }, { date: '2030-03-04', score: 70, hrv: 57 }],
    byScore: { verdict: 'clear', groups: [{ label: 'Noches de 80 o más', n: 14, mean: 69 }, { label: 'Noches de menos de 80', n: 12, mean: 58 }] },
  },
  afterTraining: {
    byDay: { verdict: 'unclear', groups: [{ label: 'Descanso', n: 20, mean: 78 }, { label: 'Suave', n: 9, mean: 79 }, { label: 'Gimnasio', n: 7, mean: 77 }, { label: 'Calidad', n: 3, mean: null }, { label: 'Larga', n: 2, mean: null }] },
    byHour: { verdict: 'few', groups: [{ label: 'Mañana', n: 15, mean: 79 }, { label: 'Tarde', n: 2, mean: null }, { label: 'Noche', n: 4, mean: null }] },
  },
  inRuns: { easyHr: { verdict: 'unclear', groups: [{ label: 'Después de dormir 80 o más', n: 6, mean: 143 }, { label: 'Después de dormir menos de 80', n: 5, mean: 145 }] } },
};

const lastNight = {
  date: TODAY, score: 74, hours: 6.5, stages: { deep: 1.2, light: 3.7, rem: 1.4, awake: 0.2 }, start: '00:40', end: '07:10', hrv: 60, restingHr: 52,
  levels: [
    { start: '00:40', end: '01:30', stage: 'light' }, { start: '01:30', end: '02:40', stage: 'deep' }, { start: '02:40', end: '02:50', stage: 'awake' },
    { start: '02:50', end: '04:00', stage: 'rem' }, { start: '04:00', end: '07:10', stage: 'light' },
  ],
  awakeCount: 2, bodyBatteryCharged: 58,
};
const nightBefore = { ...lastNight, date: '2030-03-05', score: 81, hours: 7.2, start: '00:10', end: '07:25', levels: null, awakeCount: 1, bodyBatteryCharged: 66 };

export const sleep = {
  lastNight,
  week: [nightBefore, lastNight], averages: { score: 76, hours: 6.8, hrv: 58, bedtime: '00:35', wake: '07:20' },
  month: [nightBefore, lastNight],
  ranges: { hrv: { low: 55, high: 70 }, restingHr: { low: 47, high: 51 } },
  regularity: 18,
  training: sleepTraining, goals: [],
};

export const progress = {
  running: {
    vdot: 40.2, vdotSeries: [{ date: '2030-02-20', vdot: 39.6 }, { date: TODAY, vdot: 40.2 }], load: [], predictions: [{ label: '5K', seconds: 1440 }],
    paces: [], efficiency: [], paceAt145: [], kmPerWeek: [{ weekStart: '2030-02-25', km: 18 }, { weekStart: '2030-03-04', km: 9 }], longRunCapKm: null,
  },
  gym: { streak: 2, perWeek: [], recent: [] },
  goals,
  races: [
    { ...goals[0], predictedSec: 1395, daysLeft: 56, reachOn: '2030-04-20', attempts: [{ date: '2030-02-10', timeSec: 1410 }], achievedOn: null },
    { ...goals[0], id: 2, label: '10K < 55:00', distanceM: 10000, targetSec: 3300, vdotNeeded: 36.5, progress: 1, predictedSec: 2950, daysLeft: null, date: null, reachOn: '2030-03-06', attempts: [{ date: '2030-02-20', timeSec: 3240 }], achievedOn: '2030-02-20' },
  ],
  sleepGoals: [{
    kind: 'hours', target: 7,
    progress: { week: ['2030-02-28', '2030-03-01', '2030-03-02', '2030-03-03', '2030-03-04', '2030-03-05', '2030-03-06'].map((date, i) => ({ date, met: i !== 5 })), met: 6, nights: 7, streak: 1 },
    history: [{ date: '2030-03-04', met: true, value: 7.5 }, { date: '2030-03-05', met: false, value: 6.2 }, { date: '2030-03-06', met: true, value: 7.1 }],
  }],
};

export const gym = {
  sessions: [
    { id: 'g2', date: '2030-03-05', name: 'Pierna', routineId: 'r1', durationMin: 62, volume: 2760, prs: ['Sentadilla'], exercises: [
      { id: 'sq', name: 'Sentadilla', group: 'Piernas', sets: [{ w: 65, r: 8 }, { w: 65, r: 8 }], oneRm: 82.3, pr: true },
      { id: 'curl', name: 'Curl femoral', group: 'Piernas', sets: [{ w: 40, r: 10 }], oneRm: 53.3, pr: false },
    ] },
    { id: 'g1', date: '2030-02-26', name: 'Pierna', routineId: 'r1', durationMin: 58, volume: 2640, prs: [], exercises: [
      { id: 'sq', name: 'Sentadilla', group: 'Piernas', sets: [{ w: 60, r: 10 }, { w: 60, r: 8 }], oneRm: 80, pr: false },
    ] },
  ],
  routines: [{ id: 'r1', name: 'Pierna', policy: 'Progresión lineal', perWeek: 1, change: { from: 2640, to: 2760, pct: 5 }, sessions: [{ date: '2030-02-26', volume: 2640 }, { date: '2030-03-05', volume: 2760 }], exercises: [{ id: 'sq', name: 'Sentadilla' }, { id: 'curl', name: 'Curl femoral' }] }],
  exercises: [
    { id: 'sq', name: 'Sentadilla', group: 'Piernas', policy: 'Progresión lineal', history: [{ date: '2030-02-26', oneRm: 80, topW: 60 }, { date: '2030-03-05', oneRm: 82.3, topW: 65 }], prs: ['2030-03-05'] },
    { id: 'curl', name: 'Curl femoral', group: 'Piernas', policy: 'Progresión lineal', history: [{ date: '2030-03-05', oneRm: 53.3, topW: 40 }], prs: [] },
  ],
  muscles: { weeks: ['2030-01-13', '2030-01-20', '2030-01-27', '2030-02-03', '2030-02-10', '2030-02-17', '2030-02-24', '2030-03-03'], groups: [{ group: 'Piernas', sets: [0, 0, 0, 0, 0, 0, 2, 3] }, { group: 'Espalda', sets: [0, 0, 0, 0, 0, 0, 4, 0] }] },
};

const SERIES_LENGTH: Record<string, [number, number]> = { week: [7, 1], month: [30, 1], year: [53, 7], all: [60, 7] };

/** A metric over a period: daily points ending today or weekly ones ending this Monday, climbing from 50 by one each point. */
export function series(metric: string, period: string) {
  const [count, step] = SERIES_LENGTH[period]!;
  const points = Array.from({ length: count }, (_, i) => ({
    date: new Date(Date.UTC(2030, 2, (step === 7 ? 4 : 6) - (count - 1 - i) * step)).toISOString().slice(0, 10),
    value: 50 + i, low: metric === 'hrv' ? 45 : null, high: metric === 'hrv' ? 70 + count : null,
  }));
  return { metric, period, points };
}

/** Thirty runs, so the list scrolls; the twentieth has a chat. */
export const activities = Array.from({ length: 30 }, (_, i) => ({
  id: `a${i}`, date: new Date(Date.UTC(2030, 2, 5 - i)).toISOString().slice(0, 10), sport: 'run', surface: 'street', name: `Rodaje ${i + 1}`,
  distanceKm: 8, durationMin: 48, paceSecPerKm: 360, avgHr: 140, load: 80, threadId: i === 19 ? 't9' : null,
}));

type Handler = (route: Route, body: unknown) => unknown;

/** Serves the API from memory; `overrides` replace a "METHOD /path" answer. */
export async function mockApi(page: Page, overrides: Record<string, Handler> = {}) {
  const threads: { id: string; title: string; messages: { id: number; role: string; text: string; at: string }[] }[] = [];
  const defaults: Record<string, Handler> = {
    'GET /auth/me': () => ({ signedIn: true }),
    'GET /today': () => today,
    'GET /calendar': () => calendar,
    'GET /goals': () => goals,
    'GET /settings': () => ({ aiUsdThisMonth: 0.42, aiConfigured: true, todayCards: null }),
    'PUT /settings/today-cards': () => ({ ok: true }),
    'GET /memory': () => [],
    'GET /auth/passkey': () => ({ registered: false }),
    'GET /native': () => ({ connected: false }),
    'GET /sleep-goals': () => [],
    'GET /sleep': () => sleep,
    'GET /progress': () => progress,
    'GET /gym': () => gym,
    'GET /series': (route) => {
      const q = new URL(route.request().url()).searchParams;
      return series(q.get('metric')!, q.get('period')!);
    },
    'GET /activities': () => activities,
    'GET /threads/t9': () => ({ id: 't9', title: 'Rodaje 20', messages: [] }),
    'GET /threads': () => threads.map((t) => ({ id: t.id, title: t.title, kind: 'free', updatedAt: `${TODAY}T10:00:00Z`, preview: null })),
    'POST /threads': () => {
      threads.push({ id: 't1', title: 'Charla', messages: [] });
      return { id: 't1' };
    },
    'GET /threads/t1': () => threads[0],
    'POST /threads/t1/messages': (_route, body) => {
      const t = threads[0]!;
      t.messages.push({ id: 1, role: 'user', text: (body as { text: string }).text, at: '' }, { id: 2, role: 'assistant', text: 'Dale, vamos con eso.', at: '' });
      return { ok: true };
    },
  };
  await page.route('**/api/**', async (route) => {
    const url = new URL(route.request().url());
    const key = `${route.request().method()} ${url.pathname.replace(/^\/api/, '')}`;
    const handler = overrides[key] ?? defaults[key] ?? (key.startsWith('GET /calendar/day/') ? () => calendar.find((d) => d.date === key.slice(-10)) : undefined);
    if (!handler) return route.fulfill({ status: 404, json: { error: 'not_found' } });
    const body = route.request().postDataJSON() as unknown;
    const result = await handler(route, body);
    if (result !== undefined) await route.fulfill({ json: result });
  });
}
