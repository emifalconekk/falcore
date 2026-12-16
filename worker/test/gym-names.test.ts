import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { readSetting, writeSetting } from '../src/db/profile';
import { exerciseName } from '../src/db/gym';
import { syncOpenGym } from '../src/sync/opengym';
import { freshDb } from './helpers/db';

const TODAY = new Date().toISOString().slice(0, 10);
let ctx: Awaited<ReturnType<typeof freshDb>>;
beforeAll(async () => {
  ctx = await freshDb();
  await writeSetting(ctx.db, 'gym_names', { '1299': 'press de pecho inclinado (máquina)' });
});
afterAll(async () => { await ctx.dispose(); });

const state = {
  routines: [{ id: 'r1', name: 'Pull', ex: [{ id: '0001' }] }],
  workouts: [{ d: TODAY, start: 20, name: 'Pull', entries: [
    { id: '1356', sets: [{ done: true, w: 30, r: 10 }] },
    { id: '1299', sets: [{ done: true, w: 40, r: 8 }] },
  ] }],
};

describe('gym exercise names', () => {
  it('sync keeps the catalogue name of every exercise in routines and workouts, without overwriting a name already given', async () => {
    await syncOpenGym(ctx.db, 'https://gym.test', 't', async () => Response.json({ state }));
    const names = await readSetting<Record<string, string>>(ctx.db, 'gym_names');
    expect(names).toMatchObject({
      '1356': 'lever one arm lateral high row',
      '0001': '3/4 sit-up',
      '1299': 'press de pecho inclinado (máquina)',
    });
  });
});

describe('exercise name', () => {
  it('falls back to the catalogue before showing a number', () => {
    expect(exerciseName({}, '1356')).toBe('lever one arm lateral high row');
    expect(exerciseName({}, 'zz9')).toBe('Ejercicio zz9');
  });
});
