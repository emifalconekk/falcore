import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { runTool, TOOLS } from '../src/coach/tools';
import { readSetting } from '../src/db/profile';
import { syncWeather } from '../src/sync/weather';
import { freshDb } from './helpers/db';

let ctx: Awaited<ReturnType<typeof freshDb>>;
beforeAll(async () => { ctx = await freshDb(); });
afterAll(async () => { await ctx.dispose(); });

const hourly = {
  time: ['2030-03-07T07:00', '2030-03-08T07:00', '2030-03-08T21:00'],
  temperature_2m: [18, 22, 21],
  dew_point_2m: [12, 20, 11],
  apparent_temperature: [17, 24, 20],
  precipitation_probability: [0, 10, null],
  wind_speed_10m: [9, 14, 20],
  weather_code: [1, 95, 3],
};

describe('forecast', () => {
  it('asks for three days with dew point, feels-like, wind and storms', async () => {
    let asked = '';
    await syncWeather(ctx.db, async (url) => { asked = String(url); return Response.json({ hourly }); });
    expect(asked).toContain('forecast_days=3');
    for (const field of ['dew_point_2m', 'apparent_temperature', 'wind_speed_10m', 'weather_code']) expect(asked).toContain(field);
    expect((await readSetting<unknown[]>(ctx.db, 'forecast'))?.[1]).toEqual({ time: '2030-03-08T07:00', tempC: 22, dewC: 20, feelsC: 24, precipProb: 10, windKmh: 14, storm: true });
  });

  it('gives the coach the stored forecast by day, without going online', async () => {
    expect(TOOLS.map((t) => t.name)).toContain('get_forecast');
    const result = await runTool(ctx.db, 'get_forecast', { date: '2030-03-08' });
    expect(result.isError).toBe(false);
    const days = JSON.parse(result.content) as { date: string; best: { time: string } | null; hours: unknown[] }[];
    expect(days).toHaveLength(1);
    expect(days[0]).toMatchObject({ date: '2030-03-08', best: { time: '2030-03-08T21:00' } });
    expect(JSON.parse((await runTool(ctx.db, 'get_forecast', {})).content)).toHaveLength(2);
  });

  it('says when there is no forecast for that day', async () => {
    const result = await runTool(ctx.db, 'get_forecast', { date: '2031-01-01' });
    expect(result.content).toMatch(/no forecast/);
  });
});
