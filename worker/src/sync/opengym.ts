import { withCoachNote, type GymEntry } from '@panel/core';
import { readSetting, writeSetting } from '../db/profile';
import { upsert } from '../db/upsert';
import { catalogueName } from '../db/gym';

type Set = { done?: boolean; w?: number; r?: number; phase?: string; warmup?: boolean };
type Workout = { d?: string; start?: number; end?: number; routineId?: string; prs?: string[]; name?: string; title?: string; entries?: { id: string; sets?: Set[] }[] };
type Routine = { id?: string; name?: string; policy?: string; ex?: { id?: string }[] };
type State = { _ts?: number; workouts?: Workout[]; routines?: Routine[]; customEx?: { id?: string; n?: string; bp?: string }[]; exNotes?: Record<string, string> };

export type GymRoutine = { id: string; name: string; policy: string | null; exercises: string[] };

const MS_PER_DAY = 86_400_000;

const dataUrl = (baseUrl: string) => `${baseUrl.replace(/\/+$/, '')}/api/data`;

async function readState(baseUrl: string, token: string, fetcher: typeof fetch): Promise<State> {
  const response = await fetcher(dataUrl(baseUrl), { headers: { Authorization: `Bearer ${token}` } });
  if (!response.ok) throw new Error(`openGym: HTTP ${response.status}`);
  return ((await response.json()) as { state?: State }).state ?? {};
}

const isWarmup = (s: Set) => (s.phase ? s.phase === 'warmup' : s.warmup === true);

function entriesOf(w: Workout): GymEntry[] {
  return (w.entries ?? [])
    // Warm-up sets count for nothing in openGym's numbers, so they are left out here too.
    .map((e) => ({ id: e.id, sets: (e.sets ?? []).filter((s) => s.done && !isWarmup(s)).map((s) => ({ w: s.w ?? 0, r: s.r ?? 0 })) }))
    .filter((e) => e.sets.length > 0);
}

async function mergeSetting(db: D1Database, key: string, values: Record<string, string>): Promise<void> {
  if (!Object.keys(values).length) return;
  await writeSetting(db, key, { ...(await readSetting<Record<string, string>>(db, key)), ...values });
}

/** openGym only stores the name and body part of the exercises Emilio created; built-in ones live in its own catalogue. */
async function keepCustomExercises(db: D1Database, state: State): Promise<void> {
  const custom = (state.customEx ?? []).filter((e) => e.id);
  await mergeSetting(db, 'gym_names', Object.fromEntries(custom.filter((e) => e.n).map((e) => [e.id!, e.n!])));
  await mergeSetting(db, 'gym_groups', Object.fromEntries(custom.filter((e) => e.bp).map((e) => [e.id!, e.bp!])));
}

/** Built-in exercises get their catalogue name once; a name already stored (maybe translated by hand) is kept. */
async function keepCatalogueNames(db: D1Database, state: State): Promise<void> {
  const known = (await readSetting<Record<string, string>>(db, 'gym_names')) ?? {};
  const ids = [
    ...(state.routines ?? []).flatMap((r) => (r.ex ?? []).map((e) => e.id)),
    ...(state.workouts ?? []).flatMap((w) => (w.entries ?? []).map((e) => e.id)),
  ].filter((id): id is string => Boolean(id) && !known[id!] && Boolean(catalogueName(id!)));
  await mergeSetting(db, 'gym_names', Object.fromEntries(ids.map((id) => [id, catalogueName(id)!])));
}

async function keepRoutines(db: D1Database, state: State): Promise<void> {
  const routines: GymRoutine[] = (state.routines ?? [])
    .filter((r) => r.id)
    .map((r) => ({ id: r.id!, name: r.name ?? 'Rutina', policy: r.policy ?? null, exercises: (r.ex ?? []).map((e) => e.id).filter((id): id is string => Boolean(id)) }));
  if (routines.length) await writeSetting(db, 'gym_routines', routines);
}

/** Reads the openGym app state (GET /api/data with the paired token) and stores each workout. */
export async function syncOpenGym(db: D1Database, baseUrl: string, token: string, fetcher: typeof fetch = fetch): Promise<number> {
  const state = await readState(baseUrl, token, fetcher);
  const rows = (state.workouts ?? [])
    .map((w) => {
      // Montevideo is UTC-3 all year (no daylight saving since 2015).
      const date = w.d ?? (w.start ? new Date(w.start - 3 * 3_600_000).toISOString().slice(0, 10) : null);
      if (!date) return null;
      const entries = entriesOf(w);
      const sets = entries.reduce((n, e) => n + e.sets.length, 0);
      return {
        id: String(w.start ?? date), date, name: w.name ?? w.title ?? 'Gimnasio', sets,
        exercises: JSON.stringify((w.entries ?? []).map((e) => e.id)), entries: JSON.stringify(entries),
        routine_id: w.routineId ?? null,
        duration_s: w.start && w.end && w.end > w.start ? Math.round((w.end - w.start) / 1000) : null,
        prs: JSON.stringify(w.prs ?? []),
      };
    })
    .filter((r): r is NonNullable<typeof r> => r !== null && r.sets > 0)
    // Only the recent past is needed on each run; the first import brings everything.
    .filter((r) => Date.now() - Date.parse(r.date) < 400 * MS_PER_DAY);
  if (rows.length) await db.batch(rows.map((r) => upsert(db, 'gym_sessions', 'id', r)));
  await keepCustomExercises(db, state);
  await keepCatalogueNames(db, state);
  await keepRoutines(db, state);
  return rows.length;
}

/**
 * Leaves the coach's proposal in the exercise's standing note, which the app shows under its name while training.
 * The state is read again just before writing: if the app saved in between, the note goes on top of what it saved.
 */
export async function writeGymNote(baseUrl: string, token: string, exerciseId: string, text: string, today: string, fetcher: typeof fetch = fetch): Promise<void> {
  let state = await readState(baseUrl, token, fetcher);
  const latest = await readState(baseUrl, token, fetcher);
  if (latest._ts !== state._ts) state = latest;
  const exNotes = { ...state.exNotes, [exerciseId]: withCoachNote(state.exNotes?.[exerciseId] ?? '', today, text) };
  // A newer _ts is what makes the app take this state instead of keeping its own.
  const next = { ...state, exNotes, _ts: Math.max(Date.now(), (state._ts ?? 0) + 1) };
  const response = await fetcher(dataUrl(baseUrl), { method: 'PUT', headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ state: next }) });
  if (!response.ok) throw new Error(`openGym: HTTP ${response.status}`);
}
