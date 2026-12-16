import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { readSetting, writeSetting } from '../src/db/profile';
import { syncWeather } from '../src/sync/weather';
import { buildCalendar } from '../src/views/calendar';
import { buildToday } from '../src/views/today';
import { freshDb } from './helpers/db';
import { seedPlan, seedProfile } from './helpers/seed';

const TODAY = '2030-03-06'; // Wednesday; Monday is leg day.
const mild = (date: string) => ['07:00', '12:00', '20:00'].map((t) => ({ time: `${date}T${t}`, tempC: 20, precipProb: 0, dewC: 12, feelsC: 20, windKmh: 10, gustKmh: 20, precipMm: 0, storm: false }));
const stormy = (date: string) => mild(date).map((h, i) => (i === 1 ? { ...h, storm: true } : h));

let ctx: Awaited<ReturnType<typeof freshDb>>;
beforeAll(async () => {
  ctx = await freshDb();
  await seedProfile(ctx.db);
  await seedPlan(ctx.db, [
    { id: 'q', date: TODAY, kind: 'quality', title: 'Series', main: [] },
    { id: 'e', date: '2030-03-08', kind: 'easy', title: 'Suave', main: [] },
    { id: 'l', date: '2030-03-10', kind: 'long', title: 'Larga', main: [] },
  ]);
});
afterAll(async () => { await ctx.dispose(); });

describe('weather alerts', () => {
  it('the sync also asks for rain in mm and gusts', async () => {
    let asked = '';
    const hourly = { time: ['2030-03-06T07:00'], temperature_2m: [20], dew_point_2m: [12], apparent_temperature: [20], precipitation_probability: [80], precipitation: [6.5], wind_speed_10m: [20], wind_gusts_10m: [52], weather_code: [61] };
    await syncWeather(ctx.db, async (url) => { asked = String(url); return Response.json({ hourly }); });
    expect(asked).toContain('precipitation,');
    expect(asked).toContain('wind_gusts_10m');
    expect((await readSetting<unknown[]>(ctx.db, 'forecast'))?.[0]).toMatchObject({ precipMm: 6.5, gustKmh: 52 });
  });

  it('Today shows the session with its alert, and moving offers only days the rules and the forecast allow', async () => {
    await writeSetting(ctx.db, 'forecast', [...stormy(TODAY), ...mild('2030-03-07')]);
    const { upcoming } = await buildToday(ctx.db, TODAY);
    expect(upcoming).toMatchObject({ day: 'today', session: { id: 'q' }, alerts: ['storm'], moveOptions: ['2030-03-07'] });
  });

  it('a day with its own alert is not offered to move to', async () => {
    await writeSetting(ctx.db, 'forecast', [...stormy(TODAY), ...stormy('2030-03-07')]);
    expect((await buildToday(ctx.db, TODAY)).upcoming?.moveOptions).toEqual([]);
  });

  it('the Calendar puts the alerts on each day and the move options on each run to do', async () => {
    await writeSetting(ctx.db, 'forecast', [...stormy(TODAY), ...mild('2030-03-07')]);
    const days = await buildCalendar(ctx.db, '2030-03-04', '2030-03-10', TODAY);
    expect(days[2]).toMatchObject({ date: TODAY, alerts: ['storm'], moveOptions: ['2030-03-07'] });
    expect(days[3]).toMatchObject({ alerts: [], moveOptions: [] });
  });

  it('once today is done, Today shows tomorrow with its alert', async () => {
    await ctx.db.prepare("UPDATE plan_sessions SET status = 'done' WHERE id = 'q'").run();
    await ctx.db.prepare("UPDATE plan_sessions SET date = '2030-03-07' WHERE id = 'e'").run();
    await writeSetting(ctx.db, 'forecast', [...mild(TODAY), ...stormy('2030-03-07')]);
    expect((await buildToday(ctx.db, TODAY)).upcoming).toMatchObject({ day: 'tomorrow', session: { id: 'e' }, alerts: ['storm'] });
  });
});
