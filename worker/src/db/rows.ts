// Row shapes as stored in D1 (snake_case columns).
export type DayRow = {
  date: string;
  sleep_score: number | null;
  sleep_seconds: number | null;
  deep_seconds: number | null;
  light_seconds: number | null;
  rem_seconds: number | null;
  awake_seconds: number | null;
  sleep_start: string | null;
  sleep_end: string | null;
  hrv_last_night: number | null;
  hrv_weekly: number | null;
  hrv_status: string | null;
  hrv_balanced_low: number | null;
  hrv_balanced_high: number | null;
  resting_hr: number | null;
  body_battery_high: number | null;
  body_battery_low: number | null;
  body_battery_now: number | null;
  body_battery_charged: number | null;
  calories_total: number | null;
  calories_active: number | null;
  steps: number | null;
  training_status: string | null;
  sleep_levels: string | null;
  awake_count: number | null;
  synced_at: string;
};

export type ActivityRow = {
  id: string;
  date: string;
  start_local: string;
  sport: 'run' | 'walk' | 'strength' | 'other';
  surface: 'street' | 'treadmill' | null;
  name: string;
  distance_m: number | null;
  duration_s: number | null;
  avg_hr: number | null;
  max_hr: number | null;
  calories: number | null;
  elevation_gain: number | null;
  training_load: number | null;
  aerobic_te: number | null;
  /** What the athlete logged on the watch: the face from 1 to 5 and the effort from 1 to 10. */
  feel: number | null;
  rpe: number | null;
  feel_read?: number | null;
  temp_c: number | null;
  analyzed_at: string | null;
  /** JSON: the watch laps (Lap[]) and the heart rate every 5 s (Sample[]); null until fetched. */
  laps?: string | null;
  hr_samples?: string | null;
  /** The work speed the athlete said for a treadmill run, km/h. */
  treadmill_kmh?: number | null;
  /** Kind of the plan session this run completed, when it is linked to one. */
  plan_kind?: string | null;
  /** That session's steps as JSON, only when the query brought them. */
  plan_detail?: string | null;
};

export type GymRow = { id: string; date: string; name: string; sets: number; exercises: string; entries: string; routine_id: string | null; duration_s: number | null; prs: string };

export type PlanRow = {
  id: string;
  date: string;
  kind: 'quality' | 'long' | 'easy' | 'test';
  title: string;
  detail: string;
  status: 'planned' | 'done' | 'missed';
  activity_id: string | null;
  moved_from: string | null;
  watch_workout_id?: number | null;
  /** JSON of the surface, date and detail sent, to tell whether the watch still has this version. */
  watch_sent?: string | null;
  /** 1 when it was added from the chat, outside the plan. */
  extra?: number;
};

export type GoalRow = {
  id: number;
  kind: 'race';
  distance_m: number | null;
  target_s: number | null;
  date: string | null;
  surface: 'street' | 'treadmill' | null;
  created_at: string;
};

export type MemoryRow = { id: number; category: string; text: string; source: 'ai' | 'emilio'; created_at: string; updated_at: string };
export type ThreadRow = { id: string; kind: 'workout' | 'week' | 'own'; title: string; ref: string | null; unread: number; pinned: number; created_at: string; updated_at: string };
export type MessageRow = { id: number; thread_id: string; role: 'user' | 'assistant'; content: string; created_at: string };
