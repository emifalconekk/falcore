// What a run proves by its real distances and times, read from the watch laps.
import { addDays } from './plan';
import { daysUntil } from './today-insights';
import { isWork, type Lap } from './run-detail';
import { MAX_DISTANCE_M, MAX_VDOT, MIN_DISTANCE_M, MIN_VDOT, vdotFromRace } from './vdot';

// How far the watch's distance can be from the official one.
const GPS_ERROR = 0.03;
// A shorter rep is a stride: too fast to say anything about a race.
const MIN_REP_S = 120;
// Daniels: fitness changes in about 6 weeks.
const WINDOW_DAYS = 42;
// A test outlives a session: dropping it at 6 weeks would lower the number with no loss of fitness.
const TEST_DAYS = 84;
// A rule of thumb, in VDOT points: about 1 % of the time for the watch and the day, then about 0.4 % more per week.
const TEST_MARGIN = 0.5;
const MARGIN_PER_WEEK = 0.2;

type Stretch = { meters: number; seconds: number; hr: number | null };

function stretchOf(laps: Lap[]): Stretch {
  const withHr = laps.filter((l) => l.averageHR);
  const hrSeconds = withHr.reduce((sum, l) => sum + l.duration, 0);
  return {
    meters: laps.reduce((sum, l) => sum + l.distance, 0),
    seconds: laps.reduce((sum, l) => sum + l.duration, 0),
    hr: hrSeconds ? withHr.reduce((sum, l) => sum + l.averageHR! * l.duration, 0) / hrSeconds : null,
  };
}

/** VDOT of one stretch; null when it does not fit the table. */
function vdotOf({ meters, seconds }: Stretch): number | null {
  if (seconds <= 0 || meters < MIN_DISTANCE_M || meters > MAX_DISTANCE_M * (1 + GPS_ERROR)) return null;
  const vdot = vdotFromRace(Math.min(meters, MAX_DISTANCE_M), seconds);
  return vdot >= MIN_VDOT && vdot <= MAX_VDOT ? vdot : null;
}

function best(stretches: Stretch[]): number | null {
  const vdots = stretches.map(vdotOf).filter((v): v is number => v !== null);
  return vdots.length ? Math.max(...vdots) : null;
}

/** The runs of consecutive work laps. When the watch guided a workout, the laps after its last step are not part of it. */
function workBlocks(laps: Lap[]): Lap[][] {
  const guided = laps.some((lap) => lap.wktStepIndex !== undefined);
  const blocks: Lap[][] = [[]];
  for (const lap of laps) {
    if (isWork(lap) && (!guided || lap.wktStepIndex !== undefined)) blocks.at(-1)!.push(lap);
    else blocks.push([]);
  }
  return blocks;
}

const suffixes = (block: Lap[]): Lap[][] => block.map((_, first) => block.slice(first));
const everyStretch = (block: Lap[]): Lap[][] => suffixes(block).flatMap((tail) => tail.map((_, i) => tail.slice(0, i + 1)));

/**
 * VDOT of a test or a race by its real distance and time. A race of known distance is the stretch of work laps that covers
 * it; any other effort goes up to the last work lap, so slowing down at the end counts. An easy trot before it is left out.
 * Null when no stretch fits the table.
 */
export function allOutVdot(laps: Lap[], raceDistanceM?: number | null): number | null {
  const blocks = workBlocks(laps);
  if (!raceDistanceM) return best(blocks.flatMap(suffixes).map(stretchOf));
  return best(blocks.flatMap(everyStretch).map(stretchOf).filter((s) => Math.abs(s.meters - raceDistanceM) <= raceDistanceM * GPS_ERROR));
}

/** Where the real value may be. `estimated`: it comes from sessions, not from a test or a race. */
export type VdotRange = { low: number; high: number; estimated: boolean };
/** `low` is proven in one go; `high` is what the reps of a session would give without their pauses. */
export type EffortRange = { low: number | null; high: number };

/** The reps of each workout step joined, without the pauses between them. */
function joinedReps(blocks: Lap[][]): Lap[][] {
  const reps = new Map<number, Lap[][]>();
  for (const block of blocks) {
    for (const step of new Set(block.map((l) => l.wktStepIndex))) {
      const rep = block.filter((l) => l.wktStepIndex === step);
      if (step !== undefined && stretchOf(rep).seconds >= MIN_REP_S) reps.set(step, [...(reps.get(step) ?? []), rep]);
    }
  }
  return [...reps.values()].filter((list) => list.length > 1).map((list) => list.flat());
}

/** What the hard parts of a run prove, at `hardHr` or more on average; `low` is null with only short reps. Null for an easy run. */
export function effortVdot(laps: Lap[], hardHr: number): EffortRange | null {
  const blocks = workBlocks(laps);
  const bestHard = (stretches: Lap[][]) => best(stretches.map(stretchOf).filter((s) => s.hr !== null && s.hr >= hardHr));
  const low = bestHard(blocks.flatMap(everyStretch));
  const joined = bestHard(joinedReps(blocks));
  const high = Math.max(low ?? 0, joined ?? 0);
  return high ? { low, high } : null;
}

/** What one run proved. `allOut`: a test or a race, one exact value. */
export type Effort = EffortRange & { date: string; allOut: boolean };
/** `from` is the run that sets the value, the older one when two do; `stale` when it is older than 6 weeks. */
export type VdotNow = VdotRange & { vdot: number; stale: boolean; from: string };

/** The value with its margin on `today`: `slow` and `fast` are the runs that set each end. */
function withMargin(slow: Effort, fast: Effort, today: string): VdotNow {
  const from = slow.date < fast.date ? slow.date : fast.date;
  const days = daysUntil(from, today);
  const margin = TEST_MARGIN + (MARGIN_PER_WEEK * days) / 7;
  const [low, high] = [slow.low ?? slow.high, fast.high];
  return {
    vdot: (low + high) / 2, low: Math.max(MIN_VDOT, low - margin), high: Math.min(MAX_VDOT, high + margin),
    estimated: !(slow.allOut && fast.allOut), stale: days > WINDOW_DAYS, from,
  };
}

/** The last test or race, raised by a later session only when one of its stretches proves more. */
function fromTest(test: Effort, later: Effort[], today: string): VdotNow {
  const top = later.reduce((best, e) => ((e.low ?? 0) > best.low! ? e : best), test);
  return withMargin(top, { ...top, high: top.low! }, today);
}

/** The best efforts of 6 weeks; an easier one never lowers it. */
function fromSessions(past: Effort[], today: string): VdotNow {
  const last = past.at(-1)!.date;
  // With nothing new, the window stops on the last day that session counted, so older ones never come back.
  const lastValid = addDays(last, WINDOW_DAYS);
  const end = lastValid < today ? lastValid : today;
  const counted = past.filter((e) => daysUntil(e.date, end) <= WINDOW_DAYS);
  const fast = counted.reduce((best, e) => (e.high >= best.high ? e : best));
  const proven = counted.filter((e) => e.low !== null);
  const slow = proven.length ? proven.reduce((best, e) => (e.low! >= best.low! ? e : best)) : fast;
  return withMargin(slow, fast, today);
}

/** Current VDOT: from the last test or race of 12 weeks or, without one, from the best sessions. */
export function vdotNow(efforts: Effort[], today: string): VdotNow | null {
  const past = efforts.filter((e) => e.date <= today).sort((a, b) => a.date.localeCompare(b.date));
  if (!past.length) return null;
  const test = past.filter((e) => e.allOut && daysUntil(e.date, today) <= TEST_DAYS).at(-1);
  return test ? fromTest(test, past.filter((e) => e.date > test.date), today) : fromSessions(past, today);
}
