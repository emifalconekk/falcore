import { beforeAll, describe, expect, it } from 'vitest';
import app from '../src/index';
import { createSession } from '../src/auth';
import { localDate } from '../src/dates';
import { addDays, type CalendarDay } from '@panel/core';
import { useDb } from './helpers/db';
import { seedPlan, seedProfile } from './helpers/seed';

const ctx = useDb();
let env: Record<string, unknown>;
let cookie = '';
const call = (path: string) => app.request(`/api${path}`, { headers: { Cookie: cookie } }, env);
// The route takes today from the clock, so the plan sits a few days ahead of it.
const TODAY = localDate('America/Montevideo');
const RUN_DAY = addDays(TODAY, 1);
const LONG_DAY = addDays(TODAY, 15);

beforeAll(async () => {
  env = { DB: ctx.db, APP_VERSION: 'dev', TIMEZONE: 'America/Montevideo' };
  await seedProfile(ctx.db);
  await seedPlan(ctx.db, [{ id: 'e', date: RUN_DAY, kind: 'easy', title: 'Suave', main: [] }, { id: 'l', date: LONG_DAY, kind: 'long', title: 'Larga', main: [{ kind: 'run', km: 14, hr: [120, 140] }] }]);
  cookie = `panel_session=${await createSession(ctx.db)}`;
});

describe('the month and the day', () => {
  it('the month brings only what the grid shows: no move options', async () => {
    const days = (await (await call(`/calendar?from=${addDays(TODAY, -10)}&to=${addDays(TODAY, 20)}`)).json()) as CalendarDay[];
    expect(days.find((d) => d.date === RUN_DAY)).toMatchObject({ run: { id: 'e' }, moveOptions: [] });
  });

  it('each planned run says about how many km it is, and null when its steps cannot tell', async () => {
    const days = (await (await call(`/calendar?from=${TODAY}&to=${addDays(TODAY, 20)}`)).json()) as CalendarDay[];
    expect(days.find((d) => d.date === LONG_DAY)!.run!.km).toBe(14);
    expect(days.find((d) => d.date === RUN_DAY)!.run!.km).toBeNull();
  });

  it('the day brings its detail, with where the run can move', async () => {
    const response = await call(`/calendar/day/${RUN_DAY}`);
    expect(response.status).toBe(200);
    const day = (await response.json()) as CalendarDay;
    expect(day).toMatchObject({ date: RUN_DAY, run: { id: 'e' } });
    expect(day.moveOptions.length).toBeGreaterThan(0);
  });

  it('refuses a day that is not a date', async () => {
    expect((await call('/calendar/day/ayer')).status).toBe(400);
  });
});
