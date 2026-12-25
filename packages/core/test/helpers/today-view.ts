// An invented day, full of data, and the same day with nothing synced yet.
import type { DayTrend, SessionView, TodayView } from '../../src';

const DATE = '2030-03-06';
const day = (i: number) => new Date(Date.UTC(2030, 2, 6 - 13 + i)).toISOString().slice(0, 10);
const HRV = [57, 60, 56, 62, 66, 60, 63, 59, 65, 68, 62, 60, 66, 64];

const history = (): DayTrend[] => HRV.map((hrv, i) => ({
  date: day(i), sleepScore: [78, 71, 86, 80, 74, 69, 84][i % 7]!, sleepHours: 7.4, bedtime: '00:10', wake: '07:46',
  hrv, hrvLow: 55, hrvHigh: 75, hrvWeekly: 62, restingHr: 50 + (i % 4), batteryHigh: 62 + i, batteryLow: 12 + i, batteryCharged: 55,
  steps: 5900 + i * 200, deepHours: 1.3, remHours: 1.8, lightHours: 4.3, awakeHours: 0.2, calories: 2200, caloriesActive: 500,
}));

const session: SessionView = {
  id: 's1', date: DATE, kind: 'quality', title: '5 × 3 min a ritmo 5K', status: 'planned', activityId: null,
  street: [
    { kind: 'run', minutes: 10, hr: [130, 148], note: 'trote suave de calentamiento' },
    { kind: 'repeat', times: 5, steps: [{ kind: 'run', minutes: 3, pace: ['4:20', '4:30'] }, { kind: 'recover', minutes: 2 }] },
  ],
  treadmill: [],
};

export const invented = (): TodayView => structuredClone({
  date: DATE, isSunday: false, sync: { lastAt: '2030-03-06T11:00:00.000Z', hasToday: true },
  widgets: { sleepScore: 84, sleepHours: 7.4, bodyBattery: 78, restingHr: 50, restingHrBaseline: 51.2, hrv: 64, hrvWeekly: 62, hrvRange: [55, 75], vdot: 42.3, loadRatio: 1.1, steps: 8420 },
  run: session, upcoming: { day: 'today', session, alerts: ['heat'], moveOptions: [] },
  gym: { name: 'Push', done: false }, bestHour: { time: '20:00', tempC: 21.3 }, calories: { burned: 1840 },
  caloriesByActivity: [{ name: 'Rodaje suave', sport: 'run', kcal: 410 }],
  goals: [{ id: 1, kind: 'race', label: '5K sub-22', date: '2030-05-01', distanceM: 5000, targetSec: 1320, surface: 'street', vdotNeeded: 45, vdotNow: 42.3, progress: 0.94 }],
  weeklySummary: null, history: history(),
  week: [
    { date: '2030-03-04', kind: 'easy', status: 'done', km: 6.2 }, { date: '2030-03-05', kind: null, status: null, km: 0 },
    { date: DATE, kind: 'quality', status: 'planned', km: 0 }, { date: '2030-03-07', kind: null, status: null, km: 0 },
    { date: '2030-03-08', kind: null, status: null, km: 0 }, { date: '2030-03-09', kind: 'long', status: 'planned', km: 0 },
    { date: '2030-03-10', kind: null, status: null, km: 0 },
  ],
  lastRun: { id: 'a1', date: '2030-03-04', name: 'Rodaje suave', km: 6.2, durationSec: 2232, paceSecPerKm: 360, avgHr: 141, load: 80, aerobicTe: 3, vdot: 41, threadId: null, analyzed: false, verdict: null },
  weight: [{ date: '2030-01-20', kg: 79.4 }, { date: '2030-02-03', kg: 78.8 }, { date: '2030-02-20', kg: 78 }, { date: '2030-03-05', kg: 77.5 }],
} satisfies TodayView);

export const emptyToday = (): TodayView => ({
  date: DATE, isSunday: false, sync: { lastAt: null, hasToday: false },
  widgets: { sleepScore: null, sleepHours: null, bodyBattery: null, restingHr: null, restingHrBaseline: null, hrv: null, hrvWeekly: null, hrvRange: null, vdot: null, loadRatio: null, steps: null },
  run: null, upcoming: null, gym: null, bestHour: null, calories: { burned: null }, goals: [], weeklySummary: null, history: [],
  week: Array.from({ length: 7 }, (_, i) => ({ date: `2030-03-${String(4 + i).padStart(2, '0')}`, kind: null, status: null, km: 0 })), lastRun: null, weight: [],
});
