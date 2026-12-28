// What a coach message shows: formatted text, panel blocks built from stored data, and action cards.
import type { HourForecast } from './best-hour';
import type { ExerciseSession } from './gym';
import type { RunStep } from './plan';
import type { SeriesMetric, SeriesPoint } from './series';
import type { Workout } from './workout';

/** A line like `[[block trend vdot]]`: the coach asks for a block; the panel builds it. */
export type Marker = { what: 'block' | 'action'; name: string; args: string[] };
export type Segment = { kind: 'text'; text: string } | { kind: 'marker'; marker: Marker };

const MARKER_LINE = /^\[\[(block|action) ([a-z]+)((?: [^\s\]]+)*)\]\]$/;

export function splitMarkers(reply: string): Segment[] {
  const segments: Segment[] = [];
  let text: string[] = [];
  const flush = () => {
    const joined = text.join('\n').trim();
    if (joined) segments.push({ kind: 'text', text: joined });
    text = [];
  };
  for (const line of reply.split('\n')) {
    const match = MARKER_LINE.exec(line.trim());
    if (!match) {
      text.push(line);
      continue;
    }
    flush();
    segments.push({ kind: 'marker', marker: { what: match[1] as Marker['what'], name: match[2]!, args: match[3]!.trim().split(' ').filter(Boolean) } });
  }
  flush();
  return segments;
}

export type RunCompare = { date: string; km: number; paceSec: number | null; avgHr: number | null; tempC: number | null; current: boolean };
export type WeekDay = { date: string; run: 'done' | 'missed' | 'planned' | null; gym: boolean };

export type PanelBlock =
  | { type: 'trend'; metric: SeriesMetric; title: string; unit: string; points: SeriesPoint[] }
  | { type: 'forecast'; title: string; hours: Pick<HourForecast, 'time' | 'tempC' | 'dewC'>[]; best: string | null }
  | { type: 'week'; title: string; days: WeekDay[]; runs: { done: number; planned: number }; gym: number; vdot: { from: number; to: number } | null; sleepHours: number | null }
  | { type: 'night'; title: string; stages: { deep: number; light: number; rem: number; awake: number } }
  | { type: 'similar'; title: string; runs: RunCompare[] }
  | { type: 'gym'; title: string; sessions: ExerciseSession[] }
  /** `treadmill` on a treadmill run: the watch's pace and distance are wrong there, so the reps go with this speed. */
  | { type: 'series'; title: string; reps: SeriesRep[]; treadmill?: { kmh: readonly [number, number]; from: 'athlete' | 'plan' } | null }
  | { type: 'hr'; title: string; points: { t: number; hr: number }[]; ceiling: number; minutesAbove: number; paceAtHr: { hr: number; secKm: number } | null };

/** One rep: watch laps of the same workout step joined; `steadyHr` leaves out its first 2 minutes. */
export type SeriesRep = { n: number; seconds: number; meters: number; paceSecKm: number | null; avgHr: number | null; steadyHr: number | null; maxHr: number | null };

export type ActionState = 'pending' | 'done' | 'dismissed' | 'failed';
export type ChatAction =
  /** `steps` is what the card shows and the watch gets: the session with its surface's warm-up. */
  | { type: 'workout'; title: string; workout: Workout; steps: RunStep[]; state: ActionState }
  | { type: 'watch'; sessionId: string; surface: 'street' | 'treadmill'; title: string; state: ActionState }
  | { type: 'move'; sessionId: string; from: string; to: string; title: string; state: ActionState }
  | { type: 'gymnote'; exerciseId: string; title: string; text: string; state: ActionState };

export type ChatPart =
  | { kind: 'text'; text: string }
  | { kind: 'block'; block: PanelBlock }
  /** `marker` is kept so the card can be built again once its data arrives. */
  | { kind: 'missing'; text: string; marker?: string }
  | { kind: 'action'; action: ChatAction }
  | { kind: 'note'; text: string };

/** How the coach is doing this month, for the banners in a chat. */
export type CoachStatus = { state: 'ok' | 'cheap' | 'capped' | 'offline'; resetsOn: string | null };
