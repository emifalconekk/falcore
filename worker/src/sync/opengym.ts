import { withCoachNote, type GymEntry } from '@panel/core';
import { readSetting, writeSetting } from '../db/profile';
import { upsert } from '../db/upsert';

type Set = { done?: boolean; w?: number; r?: number };
type Workout = { d?: string; start?: number; name?: string; title?: string; entries?: { id: string; sets?: Set[] }[] };
type State = { _ts?: number; workouts?: Workout[]; customEx?: { id?: string; n?: string }[]; exNotes?: Record<string, string> };

const MS_PER_DAY = 86_400_000;

const dataUrl = (baseUrl: string) => `${baseUrl.replace(/\/+$/, '')}/api/data`;

async function readState(baseUrl: string, token: string, fetcher: typeof fetch): Promise<State> {
  const response = await fetcher(dataUrl(baseUrl), { headers: { Authorization: `Bearer ${token}` } });
  if (!response.ok) throw new Error(`openGym: HTTP ${response.status}`);
  return ((await response.json()) as { state?: State }).state ?? {};
}

function entriesOf(w: Workout): GymEntry[] {
  return (w.entries ?? [])
    .map((e) => ({ id: e.id, sets: (e.sets ?? []).filter((s) => s.done).map((s) => ({ w: s.w ?? 0, r: s.r ?? 0 })) }))
    .filter((e) => e.sets.length > 0);
}

/** openGym only stores the names of the exercises Emilio created; built-in ones are named in its own catalogue. */
async function keepCustomNames(db: D1Database, state: State): Promise<void> {
  const custom = Object.fromEntries((state.customEx ?? []).filter((e) => e.id && e.n).map((e) => [e.id!, e.n!]));
  if (!Object.keys(custom).length) return;
  const names = (await readSetting<Record<string, string>>(db, 'gym_names')) ?? {};
  await writeSetting(db, 'gym_names', { ...names, ...custom });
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
      return { id: String(w.start ?? date), date, name: w.name ?? w.title ?? 'Gimnasio', sets, exercises: JSON.stringify((w.entries ?? []).map((e) => e.id)), entries: JSON.stringify(entries) };
    })
    .filter((r): r is NonNullable<typeof r> => r !== null && r.sets > 0)
    // Only the recent past is needed on each run; the first import brings everything.
    .filter((r) => Date.now() - Date.parse(r.date) < 400 * MS_PER_DAY);
  if (rows.length) await db.batch(rows.map((r) => upsert(db, 'gym_sessions', 'id', r)));
  await keepCustomNames(db, state);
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
