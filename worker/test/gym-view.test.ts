import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { writeSetting } from '../src/db/profile';
import { syncOpenGym } from '../src/sync/opengym';
import { buildGym } from '../src/views/gym';
import { freshDb } from './helpers/db';

const TODAY = new Date().toISOString().slice(0, 10);
const daysAgo = (n: number) => new Date(Date.parse(`${TODAY}T12:00:00Z`) - n * 86_400_000).toISOString().slice(0, 10);
const HOUR = 3_600_000;

const state = {
  _ts: 1,
  customEx: [{ id: 'c1', n: 'sentadilla búlgara', bp: 'upper legs' }],
  routines: [{ id: 'r1', name: 'Pierna', policy: 'linear', ex: [{ id: 'sq' }, { id: 'c1' }] }],
  workouts: [
    { d: daysAgo(7), start: 100, end: 100 + HOUR, routineId: 'r1', name: 'Pierna', prs: [], entries: [
      { id: 'sq', sets: [{ done: true, w: 40, r: 10, phase: 'warmup' }, { done: true, w: 60, r: 10 }, { done: true, w: 60, r: 8 }] },
    ] },
    { d: daysAgo(0), start: 200, end: 200 + 1.5 * HOUR, routineId: 'r1', name: 'Pierna', prs: ['sq'], entries: [
      { id: 'sq', sets: [{ done: true, w: 65, r: 8 }] },
      { id: 'c1', sets: [{ done: true, w: 12, r: 10 }, { done: true, w: 12, r: 10 }] },
    ] },
  ],
};

let ctx: Awaited<ReturnType<typeof freshDb>>;
beforeAll(async () => {
  ctx = await freshDb();
  await writeSetting(ctx.db, 'gym_names', { sq: 'sentadilla' });
  await syncOpenGym(ctx.db, 'https://gym.test', 't', async () => Response.json({ state }));
});
afterAll(async () => { await ctx.dispose(); });

describe('the gym in Progress', () => {
  it('each session: exercises with sets, records, duration and volume; warm-ups left out', async () => {
    const gym = await buildGym(ctx.db, TODAY);
    expect(gym.sessions.map((s) => s.date)).toEqual([daysAgo(0), daysAgo(7)]);
    expect(gym.sessions[0]).toMatchObject({
      routineId: 'r1', durationMin: 90, volume: 760, prs: ['sentadilla'],
      exercises: [{ id: 'sq', name: 'sentadilla', group: 'Sin grupo', sets: [{ w: 65, r: 8 }], oneRm: 82.3, pr: true }, { id: 'c1', name: 'sentadilla búlgara', group: 'Piernas' }],
    });
    expect(gym.sessions[1]!.exercises[0]!.sets).toEqual([{ w: 60, r: 10 }, { w: 60, r: 8 }]);
  });

  it('each routine: how often, volume per session and its exercises', async () => {
    const [routine] = (await buildGym(ctx.db, TODAY)).routines;
    expect(routine).toMatchObject({ id: 'r1', name: 'Pierna', policy: 'Progresión lineal', sessions: [{ date: daysAgo(7), volume: 1080 }, { date: daysAgo(0), volume: 760 }] });
    expect(routine!.exercises).toEqual([{ id: 'sq', name: 'sentadilla' }, { id: 'c1', name: 'sentadilla búlgara' }]);
    expect(routine!.perWeek).toBeCloseTo(2 / 8);
  });

  it('each routine: how its volume changed from the first session to the last', async () => {
    const [routine] = (await buildGym(ctx.db, TODAY)).routines;
    expect(routine!.change).toEqual({ from: 1080, to: 760, pct: -30 });
  });

  it('built-in exercises take their muscle group from openGym\'s catalogue', async () => {
    const db = await freshDb();
    const pulldown = { ...state, customEx: [], routines: [], workouts: [{ d: TODAY, start: 1, end: 2, name: 'Espalda', prs: [], entries: [{ id: '0007', sets: [{ done: true, w: 30, r: 10 }] }] }] };
    await syncOpenGym(db.db, 'https://gym.test', 't', async () => Response.json({ state: pulldown }));
    const gym = await buildGym(db.db, TODAY);
    expect(gym.exercises[0]).toMatchObject({ id: '0007', group: 'Espalda' });
    expect(gym.muscles.groups.map((g) => g.group)).toEqual(['Espalda']);
    await db.dispose();
  });

  it('each exercise: estimated 1RM and working weight over time, records and its progression rule', async () => {
    const sq = (await buildGym(ctx.db, TODAY)).exercises.find((e) => e.id === 'sq')!;
    expect(sq).toMatchObject({ name: 'sentadilla', policy: 'Progresión lineal', prs: [daysAgo(0)] });
    expect(sq.history).toEqual([{ date: daysAgo(7), oneRm: 80, topW: 60 }, { date: daysAgo(0), oneRm: 82.3, topW: 65 }]);
  });

  it('sets per muscle group, week by week', async () => {
    const { muscles } = await buildGym(ctx.db, TODAY);
    expect(muscles.weeks).toHaveLength(8);
    const legs = muscles.groups.find((g) => g.group === 'Piernas')!;
    expect(legs.sets.at(-1)).toBe(2);
    expect(muscles.groups.find((g) => g.group === 'Sin grupo')!.sets.reduce((a, b) => a + b, 0)).toBe(3);
  });
});
