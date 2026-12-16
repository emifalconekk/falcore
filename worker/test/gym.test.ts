import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { buildParts } from '../src/coach/blocks';
import { runTool } from '../src/coach/tools';
import { readSetting } from '../src/db/profile';
import { syncOpenGym, writeGymNote } from '../src/sync/opengym';
import { freshDb } from './helpers/db';

const TODAY = new Date().toISOString().slice(0, 10);
let ctx: Awaited<ReturnType<typeof freshDb>>;
beforeAll(async () => { ctx = await freshDb(); });
afterAll(async () => { await ctx.dispose(); });

const state = {
  _ts: 5,
  customEx: [{ id: 'c1', n: 'sentadilla búlgara' }],
  exNotes: { sq: 'Asiento en 4' },
  workouts: [
    { d: TODAY, start: 10, name: 'Pierna', entries: [
      { id: 'sq', sets: [{ done: true, w: 60, r: 10 }, { done: true, w: 60, r: 8 }, { done: false, w: 60, r: 0 }] },
      { id: 'c1', sets: [{ done: true, w: 12, r: 10 }] },
    ] },
  ],
};

describe('openGym weights', () => {
  it('sync keeps weight and reps of each done set, and the names of custom exercises', async () => {
    await syncOpenGym(ctx.db, 'https://gym.test', 't', async () => Response.json({ state }));
    const row = await ctx.db.prepare("SELECT entries FROM gym_sessions WHERE id = '10'").first<{ entries: string }>();
    expect(JSON.parse(row!.entries)).toEqual([{ id: 'sq', sets: [{ w: 60, r: 10 }, { w: 60, r: 8 }] }, { id: 'c1', sets: [{ w: 12, r: 10 }] }]);
    expect(await readSetting(ctx.db, 'gym_names')).toEqual({ c1: 'sentadilla búlgara' });
  });

  it('the coach reads sessions with names and sets', async () => {
    const result = JSON.parse((await runTool(ctx.db, 'get_gym', { from: TODAY, to: TODAY })).content);
    expect(result[0]).toMatchObject({ date: TODAY, name: 'Pierna', exercises: [{ id: 'sq', name: 'Ejercicio sq', sets: ['60×10', '60×8'] }, { id: 'c1', name: 'sentadilla búlgara', sets: ['12×10'] }] });
  });

  it('builds the last sessions of an exercise as a block', async () => {
    const [part] = await buildParts(ctx.db, '[[block gym c1]]', TODAY);
    expect(part).toEqual({ kind: 'block', block: { type: 'gym', title: 'sentadilla búlgara · últimas sesiones', sessions: [{ date: TODAY, sets: [{ w: 12, r: 10 }] }] } });
    expect((await buildParts(ctx.db, '[[block gym nope]]', TODAY))[0]).toMatchObject({ kind: 'missing' });
  });
});

describe('the coach note in openGym', () => {
  function fakeGym(versions: object[]) {
    const puts: { exNotes: Record<string, string>; _ts: number }[] = [];
    const fetcher = async (_url: string | URL | Request, init?: RequestInit) => {
      if (init?.method === 'PUT') {
        puts.push(JSON.parse(String(init.body)).state);
        return Response.json({ ok: true });
      }
      return Response.json({ state: versions.length > 1 ? versions.shift() : versions[0] });
    };
    return { puts, fetcher: fetcher as typeof fetch };
  }

  it('adds the proposal under Emilio\'s note and marks the state as newer', async () => {
    const gym = fakeGym([state]);
    await writeGymNote('https://gym.test', 't', 'sq', 'Probá 62,5 kg.', '2030-12-16', gym.fetcher);
    expect(gym.puts).toHaveLength(1);
    expect(gym.puts[0]!.exNotes.sq).toBe('Asiento en 4\nCoach 16/12: Probá 62,5 kg.');
    expect(gym.puts[0]!._ts).toBeGreaterThan(5);
    expect(gym.puts[0]).toMatchObject({ workouts: state.workouts, customEx: state.customEx });
  });

  it('when the app saved in between, writes over what the app saved', async () => {
    const saved = { ...state, _ts: 9, exNotes: { sq: 'Asiento en 5' } };
    const gym = fakeGym([state, saved, saved]);
    await writeGymNote('https://gym.test', 't', 'sq', 'Probá 62,5 kg.', '2030-12-16', gym.fetcher);
    expect(gym.puts.at(-1)!.exNotes.sq).toBe('Asiento en 5\nCoach 16/12: Probá 62,5 kg.');
  });

  it('the coach proposes a note only through a card Emilio taps', async () => {
    const result = await runTool(ctx.db, 'propose_gym_note', { exercise: 'c1', text: 'Probá 14 kg.' });
    expect(JSON.parse(result.content)).toEqual({ proposed: true, exercise: 'sentadilla búlgara' });
    expect((await runTool(ctx.db, 'propose_gym_note', { exercise: 'nope', text: 'x' })).isError).toBe(true);
  });
});
