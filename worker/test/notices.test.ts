import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { addDays } from '@panel/core';
import { writeSetting } from '../src/db/profile';
import { latestNotice, saveSubscription } from '../src/db/push';
import { sendDueNotice } from '../src/sync/notices';
import { analysisNotice, waitForAnalysis } from '../src/sync/analysis-notice';
import { freshDb } from './helpers/db';
import { pushKeys } from './helpers/push';
import { day, seedDays, seedPlan, seedProfile } from './helpers/seed';

const TODAY = '2030-03-06';
let ctx: Awaited<ReturnType<typeof freshDb>>;
let keys: Awaited<ReturnType<typeof pushKeys>>;
let pushes = 0;
const fetcher = (async () => { pushes += 1; return new Response(null, { status: 201 }); }) as unknown as typeof fetch;
const at = (time: string, date = TODAY) => sendDueNotice(ctx.db, keys, { date, time }, fetcher);
const lowHrv = (date: string) => day(date, { hrv_last_night: 45, hrv_weekly: 48, hrv_balanced_low: 50, hrv_balanced_high: 70, sleep_score: 80 });

beforeAll(async () => {
  ctx = await freshDb();
  keys = await pushKeys();
  await seedProfile(ctx.db);
});
beforeEach(async () => {
  pushes = 0;
  await ctx.db.batch(['push_subscriptions', 'notices_sent', 'sleep_goals', 'days', 'plan_sessions'].map((t) => ctx.db.prepare(`DELETE FROM ${t}`)));
  await ctx.db.prepare("DELETE FROM settings WHERE key IN ('latest_notice', 'forecast')").run();
  await saveSubscription(ctx.db, { endpoint: 'https://push.example/abc', keys: { p256dh: 'p', auth: 'a' } });
});
afterAll(async () => { await ctx.dispose(); });

const bedtimeGoal = (target: string) => ctx.db.prepare("INSERT INTO sleep_goals (kind, target) VALUES ('bedtime', json_quote(?))").bind(target).run();

describe('bedtime notice', () => {
  it('goes out once a night, before the bedtime goal', async () => {
    await bedtimeGoal('23:30');
    expect(await at('22:00')).toBeNull();
    expect(await at('22:30')).toBe('bedtime');
    expect(await latestNotice(ctx.db)).toEqual({ title: 'Hora de soltar el celular', body: 'En 60 min es tu hora de acostarte (23:30).', url: '/sueno' });
    expect(await at('23:00')).toBeNull();
    expect(pushes).toBe(1);
  });

  it('a goal after midnight still counts as one night', async () => {
    await bedtimeGoal('00:30');
    expect(await at('23:30')).toBe('bedtime');
    expect(await at('00:00', addDays(TODAY, 1))).toBeNull();
  });

  it('without a bedtime goal there is no reminder', async () => {
    expect(await at('22:30')).toBeNull();
  });
});

describe('recovery notice', () => {
  it('says what stands out with its numbers, and not again for a week', async () => {
    await seedDays(ctx.db, [lowHrv(TODAY)]);
    expect(await at('10:00')).toBe('recovery');
    expect(await latestNotice(ctx.db)).toEqual({ title: 'HRV por debajo de tu rango', body: 'El promedio de la semana es 48 ms y tu rango es 50–70.', url: '/' });
    const later = addDays(TODAY, 6);
    await seedDays(ctx.db, [lowHrv(later)]);
    expect(await at('10:00', later)).toBeNull();
    const nextWeek = addDays(TODAY, 7);
    await seedDays(ctx.db, [lowHrv(nextWeek)]);
    expect(await at('10:00', nextWeek)).toBe('recovery');
  });

  it('joins several causes in one notice', async () => {
    await seedDays(ctx.db, [-2, -1, 0].map((d) => ({ ...lowHrv(addDays(TODAY, d)), sleep_score: 50 })));
    await at('10:00');
    expect(await latestNotice(ctx.db)).toMatchObject({ title: 'Dos señales para mirar', body: 'El promedio de la semana es 48 ms y tu rango es 50–70. Tres noches seguidas con puntaje menor a 60.' });
  });

  it('waits for today\'s data and for the daytime', async () => {
    await seedDays(ctx.db, [lowHrv(addDays(TODAY, -1))]);
    expect(await at('10:00')).toBeNull();
    await seedDays(ctx.db, [lowHrv(TODAY)]);
    expect(await at('07:30')).toBeNull();
    expect(await at('21:00')).toBeNull();
  });
});

describe('one notice at a time', () => {
  it('leaves the second for the next sync, because the phone reads only the latest', async () => {
    const tomorrow = addDays(TODAY, 1);
    await seedPlan(ctx.db, [{ id: 'q', date: tomorrow, kind: 'quality', title: 'Series', main: [] }]);
    await writeSetting(ctx.db, 'forecast', [{ time: `${tomorrow}T14:00`, tempC: 20, precipProb: 0, dewC: 12, feelsC: 20, gustKmh: 20, precipMm: 0, storm: true }]);
    await seedDays(ctx.db, [lowHrv(TODAY)]);
    expect(await at('20:00')).toBe('weather');
    expect(await at('20:30')).toBe('recovery');
    expect(pushes).toBe(2);
  });
});

describe('analysis notice', () => {
  it('goes only to someone who left while it was being written', async () => {
    expect(await analysisNotice(ctx.db, keys, 'a1', 't1', fetcher)).toBe(false);
    await waitForAnalysis(ctx.db, 'a1');
    await waitForAnalysis(ctx.db, 'a1');
    expect(await analysisNotice(ctx.db, keys, 'a1', 't1', fetcher)).toBe(true);
    expect(await latestNotice(ctx.db)).toEqual({ title: 'Tu análisis está listo', body: 'Tocá para leerlo y charlarlo con el coach.', url: '/chat/t1' });
    expect(await analysisNotice(ctx.db, keys, 'a1', 't1', fetcher)).toBe(false);
  });
});
