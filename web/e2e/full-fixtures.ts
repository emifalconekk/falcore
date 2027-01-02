// The app with everything in it: every card, chart and block at once, with the longest real-world texts. Invented data.
import type { Page } from '@playwright/test';
import { runMap, runTracks } from './map-fixtures';
import { activities, mockApi, progress, session, sleep, TODAY, today } from './fixtures';

const day = (offset: number) => new Date(Date.UTC(2030, 2, 6 + offset)).toISOString().slice(0, 10);

const fullToday = {
  ...today, lastRun: { ...today.lastRun, feel: 2, rpe: 10 }, bestHour: { time: '20:00', tempC: 21, dewC: 16 },
  weeklySummary: { weekStart: '2030-02-25', threadId: null },
  calories: { burned: 2310 }, caloriesByActivity: [{ name: 'Rodaje suave por la rambla', sport: 'run', kcal: 612 }],
  gym: { name: 'Push', done: true },
  goals: [...today.goals, { ...today.goals[0], id: 2, label: '10K sub-50', date: '2030-06-01', distanceM: 10000, targetSec: 3000, vdotNeeded: 41.1 }],
};

const fullProgress = {
  ...progress,
  goals: fullToday.goals,
  running: {
    ...progress.running,
    vdotSeries: Array.from({ length: 12 }, (_, i) => ({ date: day(-77 + i * 7), vdot: 38 + i * 0.2 })),
    load: Array.from({ length: 28 }, (_, i) => ({ date: day(-27 + i), acute: 300 + i * 5, chronic: 310, ratio: 0.9 + i * 0.01 })),
    predictions: [{ label: '5K', seconds: 1440 }, { label: '10K', seconds: 2990 }, { label: '21K', seconds: 6630 }],
    predictionSeries: [0, 1].map((i) => ({ date: day(-7 + i * 7), times: [{ label: '5K', seconds: 1450 - i * 10 }, { label: '10K', seconds: 3010 - i * 20 }, { label: '21K', seconds: 6680 - i * 50 }] })),
    paces: [
      { label: 'Suave', street: '5:55–6:35', treadmill: '9,1–10,1', hr: '130–145' }, { label: 'Umbral', street: '4:58–5:05', treadmill: '11,8–12,1', hr: '165–172' },
      { label: 'Intervalos', street: '4:35–4:40', treadmill: '12,9–13,1', hr: '175–184' },
    ],
    efficiency: Array.from({ length: 9 }, (_, i) => ({ date: day(-60 + i * 7), ef: 1.21 + i * 0.01 })),
    paceAt145: [{ month: '2029-12', secPerKm: 385 }, { month: '2030-01', secPerKm: 379 }, { month: '2030-02', secPerKm: 371 }, { month: '2030-03', secPerKm: 366 }],
    longRunCapKm: 15.4,
  },
  gym: { ...progress.gym, perWeek: Array.from({ length: 8 }, (_, i) => ({ weekStart: day(-51 + i * 7), sessions: 3 + (i % 3) })) },
};

const goalWeek = Array.from({ length: 7 }, (_, i) => ({ date: day(i - 6), met: i === 2 ? null : i !== 5 }));
const fullSleep = {
  ...sleep,
  week: Array.from({ length: 7 }, (_, i) => ({ ...sleep.lastNight, date: day(i - 6), start: '00:40', end: '07:50' })),
  goals: [{ kind: 'hours', target: 7, progress: { week: goalWeek, met: 5, nights: 6, streak: 1 } }, { kind: 'bedtime', target: '00:30', progress: { week: goalWeek, met: 5, nights: 6, streak: 1 } }],
};

const kinds = { 2: ['quality', '5 × 3 min a ritmo 5K'], 3: ['easy', 'Rodaje en zona 2 con seis rectas al final'], 5: ['long', 'Larga de 95 min en zona 2'], 6: ['easy', 'Suave 40 min'] } as const;
const gymDays: Record<number, string> = { 0: 'Pierna', 1: 'Pull', 3: 'Push', 4: 'Pull', 6: 'Push' };
/** A whole month planned: five runs and five gym days a week, one missed and one storm. */
const fullCalendar = Array.from({ length: 35 }, (_, i) => {
  const date = day(i - 9);
  const kind = kinds[(i % 7) as keyof typeof kinds];
  const done = date < TODAY;
  const missed = i === 2;
  const km = kind?.[0] === 'long' ? 14 : 7;
  return {
    date,
    run: kind ? { ...session, id: `c${i}`, date, kind: kind[0], title: kind[1], km, status: missed ? 'missed' : done ? 'done' : 'planned', activityId: done && !missed ? `r${i}` : null } : null,
    gym: gymDays[i % 7] ?? null,
    done: { runs: kind && done && !missed ? [{ id: `r${i}`, date, sport: 'run', surface: 'street', name: kind[1], distanceKm: km + 0.2 }] : [], gym: done && i % 7 in gymDays },
    alerts: date === '2030-03-07' ? ['storm', 'wind'] : [], moveOptions: date === TODAY ? ['2030-03-08'] : [],
  };
});

const hr = Array.from({ length: 40 }, (_, i) => ({ t: i * 60, hr: 128 + Math.round(26 * Math.sin(i / 7)) }));
const seriesBlock = { type: 'series', title: 'Series 6 × 800', reps: [251, 250, 253, 249, 251, 248].map((paceSecKm, i) => ({ n: i + 1, seconds: 198 + i, meters: 800, paceSecKm, steadyHr: 168 + i, maxHr: 176 + i })) };
const hrBlock = { type: 'hr', title: 'FC de la corrida', points: hr, ceiling: 145, minutesAbove: 16, paceAtHr: { hr: 145, secKm: 352 } };

const block = (b: object) => ({ kind: 'block', block: b });
export const FULL_CHAT = {
  id: 't7', title: 'Series 6 × 800 en la pista de atletismo', coach: { state: 'cheap', resetsOn: '2030-04-01' },
  messages: [
    { id: 1, role: 'user', text: '¿Cómo salió? Sentí las últimas dos más pesadas de lo que pensaba.', at: '' },
    { id: 2, role: 'assistant', text: '', at: '', parts: [
      { kind: 'text', text: 'Buena sesión. **Las seis salieron parejas** y la FC se estabilizó donde tenía que estar.\n\n### Qué cambia\n- El jueves, 8 km suaves.\n- El sábado, la larga queda igual.' },
      block(seriesBlock), block(hrBlock),
      block({ type: 'trend', metric: 'vdot', title: 'VDOT · último mes', unit: '', points: [41.2, 41.9, 42.4, 42.9].map((value, i) => ({ date: day(-27 + i * 9), value })) }),
      block({ type: 'forecast', title: 'Jueves 7 · por hora', hours: [18, 19, 23, 27, 25].map((tempC, i) => ({ time: `2030-03-07T${String(7 + i * 3).padStart(2, '0')}:00`, tempC, dewC: 12 + i })), best: '2030-03-07T07:00' }),
      block({ type: 'night', title: 'Fases de la noche del 5 mar', stages: { deep: 1.1, light: 4.2, rem: 1.5, awake: 0.4 } }),
      block({ type: 'similar', title: 'Comparada con 2 parecidas', runs: [{ date: '2030-03-05', km: 10.5, paceSec: 314, avgHr: 144, tempC: 21, current: true }, { date: '2030-02-27', km: 11, paceSec: 320, avgHr: 146, tempC: 24, current: false }] }),
      block({ type: 'week', title: 'Semana del 4 mar al 10 mar', days: Array.from({ length: 7 }, (_, i) => ({ date: day(i - 2), run: i === 0 ? 'done' : i === 2 ? 'missed' : i === 4 ? 'planned' : null, gym: i % 2 === 0 })), runs: { done: 1, planned: 3 }, gym: 4, vdot: { from: 42.2, to: 42.9 }, sleepHours: 7.05 }),
      block({ type: 'gym', title: 'Sentadilla · últimas sesiones', sessions: [{ date: '2030-03-05', sets: [{ w: 62.5, r: 8 }, { w: 62.5, r: 8 }, { w: 62.5, r: 7 }, { w: 60, r: 10 }] }] }),
      { kind: 'missing', text: 'No se pudo armar ese bloque.' },
      { kind: 'text', text: 'Mañana hay tormenta a la tarde. ¿Paso la suave al viernes 8?' },
      { kind: 'action', action: { type: 'move', sessionId: 's1', from: '2030-03-07', to: '2030-03-08', title: 'Rodaje en zona 2 con seis rectas al final', state: 'pending' } },
      { kind: 'action', action: { type: 'watch', sessionId: 's2', surface: 'treadmill', title: 'Series 6 × 800 · jue 7 mar', state: 'failed' } },
      { kind: 'note', text: 'Guardado en tu memoria: molestia en el gemelo derecho' },
    ] },
  ],
};

export const EVERY_CARD = ['run', 'vdot', 'sueno', 'battery', 'hrv', 'fc', 'gym', 'calories', 'week', 'lastRun', 'race', 'load', 'steps', 'weight'];

/** Serves the full app. */
export async function mockFullApi(page: Page) {
  await page.clock.setFixedTime(new Date(`${TODAY}T15:00:00Z`));
  await mockApi(page, {
    'GET /today': () => fullToday,
    'GET /settings': () => ({ aiUsdThisMonth: 1.42, aiConfigured: true, todayCards: EVERY_CARD }),
    'GET /progress': () => fullProgress,
    'GET /map': () => runMap,
    'GET /map/tracks': () => runTracks,
    'GET /sleep': () => fullSleep,
    'GET /calendar': () => fullCalendar,
    ...Object.fromEntries(fullCalendar.map((d) => [`GET /calendar/day/${d.date}`, () => d])),
    'GET /memory': () => [{ id: 1, category: 'Salud', text: 'Molestia en el gemelo derecho después de las series largas en la pista', source: 'ai', updatedAt: '' }, { id: 2, category: 'general', text: 'Prefiere correr a la tarde', source: 'emilio', updatedAt: '' }],
    'GET /sleep-goals': () => [{ kind: 'hours', target: 7 }, { kind: 'bedtime', target: '00:30' }],
    'GET /threads': () => ['Series 6 × 800 en la pista de atletismo', 'Semana del 25 feb'].map((title, i) => ({ id: `t${7 + i}`, title, kind: i ? 'week' : 'run', pinned: i === 1, updatedAt: `${TODAY}T10:00:00Z`, preview: 'Buena sesión. Las seis salieron parejas y la FC se estabilizó.' })),
    'GET /threads/t7': () => FULL_CHAT,
    'GET /activities': () => activities.map((a, i) => ({ ...a, distanceKm: 10.4, feel: (i % 5) + 1, rpe: 10 - (i % 10), threadId: `t${i}` })),
    'GET /activities/a0': () => ({
      activity: { id: 'a0', date: '2030-03-05', sport: 'run', surface: 'street', name: 'Rodaje 1', distanceKm: 8.24, durationMin: 48, paceSecPerKm: 352, avgHr: 140, load: 80, feel: 4, rpe: 8, threadId: null },
      aerobicTe: 3.1, vdot: 40.5, tempC: 21, series: seriesBlock, hr: hrBlock,
    }),
    'GET /settings/ai': () => ({ spentUsd: 1.42, capUsd: 5, cheapFromUsd: 4, projectedUsd: 3.1, byDay: Array.from({ length: 6 }, (_, i) => ({ date: day(i - 5), usd: 0.2 + i * 0.02 })), byKind: { chats: 1, analyses: 0.42 }, topChats: [{ threadId: 't7', title: 'Series 6 × 800 en la pista de atletismo', usd: 0.4 }] }),
  });
}
