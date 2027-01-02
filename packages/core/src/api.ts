import type { PanelBlock } from './chat';
// Response shapes shared by the Worker and the web app.
import type { Comparison } from './compare';
import type { VdotRange } from './effort';
import type { WeatherAlert } from './weather-alerts';
import type { RunStep, SessionKind, Surface } from './plan';
import type { VolumeChange } from './gym';
import type { Period, SeriesMetric, SeriesPoint } from './series';
import type { SleepGoal, SleepGoalProgress } from './sleep-goals';

export type SessionView = {
  id: string;
  date: string;
  kind: SessionKind;
  title: string;
  status: 'planned' | 'done' | 'missed';
  activityId: string | null;
  street: RunStep[];
  treadmill: RunStep[];
  /** About how long it is on the street; missing in answers saved before it existed. */
  km?: number | null;
  /** The version on the watch; `current` until the session changes after it was sent. */
  watch?: { surface: Surface; current: boolean } | null;
  /** Added from the chat: it does not count towards the plan. */
  extra?: boolean;
};

export type GoalView = {
  id: number;
  kind: 'race';
  label: string;
  date: string | null;
  distanceM: number | null;
  targetSec: number | null;
  surface: Surface | null;
  vdotNeeded: number | null;
  vdotNow: number | null;
  progress: number | null;
};

/** One day of recovery numbers, for the two-week trends in the Today sheets. */
export type DayTrend = {
  date: string;
  sleepScore: number | null;
  sleepHours: number | null;
  bedtime: string | null;
  hrv: number | null;
  hrvLow: number | null;
  hrvHigh: number | null;
  restingHr: number | null;
  batteryHigh: number | null;
  batteryLow: number | null;
  batteryCharged: number | null;
  steps: number | null;
  deepHours: number | null;
  remHours: number | null;
  lightHours: number | null;
  awakeHours: number | null;
  wake: string | null;
  calories: number | null;
  caloriesActive: number | null;
  hrvWeekly: number | null;
};

export type TodayView = {
  date: string;
  isSunday: boolean;
  sync: { lastAt: string | null; hasToday: boolean };
  widgets: {
    sleepScore: number | null;
    sleepHours: number | null;
    bodyBattery: number | null;
    restingHr: number | null;
    restingHrBaseline: number | null;
    hrv: number | null;
    hrvWeekly: number | null;
    hrvRange: [number, number] | null;
    vdot: number | null;
    /** Missing in a copy the phone saved before it existed. */
    vdotRange?: VdotRange | null;
    loadRatio: number | null;
    steps: number | null;
  };
  run: SessionView | null;
  /** The run to show: today's, done or not, or tomorrow's if there is none today. `finished` once today's synced. */
  upcoming: {
    day: 'today' | 'tomorrow'; session: SessionView; alerts: WeatherAlert[]; moveOptions: string[];
    finished?: { analyzed: boolean; verdict: string | null; km: number; durationSec: number; paceSecPerKm: number | null; avgHr: number | null };
  } | null;
  gym: { name: string; done: boolean } | null;
  /** dewC is missing while the stored forecast predates it. */
  /** `tomorrow` when no good hour is left today. */
  bestHour: { time: string; tempC: number; dewC?: number; tomorrow?: true } | null;
  calories: { burned: number | null };
  /** What each of today's activities burned, biggest first. */
  caloriesByActivity?: { name: string; sport: string; kcal: number }[];
  goals: GoalView[];
  weeklySummary: { weekStart: string; threadId: string | null } | null;
  history: DayTrend[];
  /** Monday to Sunday of this week. */
  week: { date: string; kind: 'quality' | 'long' | 'easy' | 'test' | null; status: 'planned' | 'done' | 'missed' | null; km: number }[];
  lastRun: RunFeel & {
    id: string; date: string; name: string; km: number; durationSec: number; paceSecPerKm: number | null;
    avgHr: number | null; load: number | null; aerobicTe: number | null; vdot: number | null;
    /** The run's one chat, once any button opened it; the verdict is the analysis's first sentence. */
    threadId: string | null; analyzed: boolean; verdict: string | null;
  } | null;
  /** Last four months of weigh-ins, oldest first. */
  weight: { date: string; kg: number }[];
};

export type NightView = {
  date: string;
  score: number | null;
  hours: number | null;
  stages: { deep: number; light: number; rem: number; awake: number } | null;
  start: string | null;
  end: string | null;
  hrv: number | null;
  restingHr: number | null;
  /** Garmin's segments in local time; null for nights synced before they were stored. */
  levels: SleepLevel[] | null;
  awakeCount: number | null;
  bodyBatteryCharged: number | null;
};

export type SleepLevel = { start: string; end: string; stage: 'deep' | 'light' | 'rem' | 'awake' };

export type SleepView = {
  lastNight: NightView | null;
  week: NightView[];
  averages: { score: number | null; hours: number | null; hrv: number | null; bedtime: string | null; wake: string | null };
  /** The last 4 weeks of nights, for the trend sheet. */
  month: NightView[];
  /** Your normal range: HRV from Garmin's baseline, resting HR from the last 4 weeks. */
  ranges: { hrv: { low: number; high: number } | null; restingHr: { low: number; high: number } | null };
  /** Minutes, on average, away from your usual bedtime over the last 4 weeks. */
  regularity: number | null;
  training: SleepTrainingView;
  goals: SleepGoalView[];
};

/** A sleep goal with how the last nights went against it. */
export type SleepGoalView = SleepGoal & { progress: SleepGoalProgress };

/** How one activity went: what the list shows plus weather, effort and, for runs with laps, the rep table and heart rate. */
export type ActivityDetail = {
  activity: ActivityView;
  tempC: number | null; aerobicTe: number | null; vdot: number | null;
  series: PanelBlock | null; hr: PanelBlock | null;
  threadId: string | null; analyzed: boolean;
};

/** The face (1 to 5) and the effort (1 to 10) logged on the watch. Missing in a copy the phone saved before they existed. */
export type RunFeel = { feel?: number | null; rpe?: number | null };

export type ActivityView = RunFeel & {
  id: string;
  date: string;
  sport: 'run' | 'walk' | 'strength' | 'other';
  surface: Surface | null;
  name: string;
  distanceKm: number | null;
  durationMin: number | null;
  paceSecPerKm: number | null;
  avgHr: number | null;
  load: number | null;
  threadId: string | null;
};

export type GymSessionView = { id: string; date: string; name: string; sets: number };

export type ProgressView = {
  running: {
    vdot: number | null;
    /** Missing in a copy the phone saved before it existed, as `fast` and `slow` below. */
    vdotRange?: VdotRange | null;
    /** True when the last run it counts is older than 6 weeks. */
    vdotStale: boolean;
    /** Date of the last run it counts; null without a VDOT. */
    vdotFrom: string | null;
    vdotSeries: { date: string; vdot: number }[];
    load: { date: string; acute: number; chronic: number; ratio: number | null }[];
    predictions: { label: string; seconds: number; fast?: number; slow?: number }[];
    /** Week by week, what each classic distance's VDOT predicts. */
    predictionSeries: { date: string; times: { label: string; seconds: number }[] }[];
    paces: { label: string; street: string; treadmill: string; hr: string }[];
    /** Efficiency factor of each easy street run of the last year, oldest first. */
    efficiency: { date: string; ef: number }[];
    paceAt145: { month: string; secPerKm: number }[];
    kmPerWeek: { weekStart: string; km: number }[];
    longRunCapKm: number | null;
  };
  gym: { streak: number; perWeek: { weekStart: string; sessions: number }[]; recent: GymSessionView[] };
  goals: GoalView[];
  races: RaceGoalView[];
  sleepGoals: SleepGoalDetail[];
};

/** A race goal with how it is going; reached goals carry the day of the run that did it. */
export type RaceGoalView = GoalView & {
  predictedSec: number | null; daysLeft: number | null; reachOn: string | null;
  attempts: { date: string; timeSec: number }[]; achievedOn: string | null;
  /** Predicted time the day the goal was set, where the bar starts. */
  startSec: number | null;
  /** Share of the improvement done, from `startSec` (0) to the target (1). */
  bar: number | null;
  /** Whether the trend gets there by the race date. */
  pace: 'green' | 'yellow' | 'red' | null;
};
/** A sleep goal with the last month night by night: the number that counts for it, and whether it met it. */
export type SleepGoalDetail = SleepGoalView & { history: { date: string; met: boolean | null; value: string | number | null }[] };

export type CalendarDay = {
  date: string;
  run: SessionView | null;
  gym: string | null;
  done: { runs: ActivityView[]; gym: boolean };
  /** Weather alerts from the forecast; empty past it. */
  alerts: WeatherAlert[];
  /** Days a run to do can move to; empty when there is none, or nothing to move. */
  moveOptions: string[];
};

export type MemoryItem = { id: number; category: string; text: string; source: 'ai' | 'emilio'; updatedAt: string };

/** One metric over the chosen period, for the charts with a period picker. */
export type SeriesView = { metric: SeriesMetric; period: Period; points: SeriesPoint[] };

/** The gym tab of Progress and its sheets, read from openGym. */
export type GymExerciseSets = { id: string; name: string; group: string; sets: { w: number; r: number }[]; oneRm: number | null; pr: boolean };
export type GymSessionDetail = { id: string; date: string; name: string; routineId: string | null; durationMin: number | null; volume: number; prs: string[]; exercises: GymExerciseSets[] };
export type GymRoutineView = { id: string; name: string; policy: string | null; perWeek: number; sessions: { date: string; volume: number }[]; change: VolumeChange | null; exercises: { id: string; name: string }[] };
export type GymExerciseView = { id: string; name: string; group: string; policy: string | null; history: { date: string; oneRm: number | null; topW: number }[]; prs: string[] };
export type GymView = {
  sessions: GymSessionDetail[];
  routines: GymRoutineView[];
  exercises: GymExerciseView[];
  muscles: { weeks: string[]; groups: { group: string; sets: number[] }[] };
};

/** Sleep against training, computed by code; every comparison carries how many cases each group has. */
export type SleepTrainingView = {
  hrv: { points: { date: string; score: number; hrv: number }[]; byScore: Comparison };
  afterTraining: { byDay: Comparison; byHour: Comparison };
  inRuns: { easyHr: Comparison };
};

/** What the AI cost this month, for the detail in Settings. Amounts in USD. */
export type AiSpendView = {
  spentUsd: number;
  capUsd: number;
  cheapFromUsd: number;
  /** Spent so far, extended at the same daily pace to the end of the month. */
  projectedUsd: number;
  byDay: { date: string; usd: number }[];
  byKind: { chats: number; analyses: number };
  topChats: { threadId: string; title: string; usd: number }[];
};
