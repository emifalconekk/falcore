import { describe, expect, it } from 'vitest';
import { addDays, effortVdot, vdotFromRace, vdotNow, type Lap } from '../src';

const HARD_HR = 165;
const lap = (intensityType: string, wktStepIndex: number | undefined, distance: number, duration: number, averageHR: number): Lap => ({ intensityType, wktStepIndex, distance, duration, averageHR });
const warmup = lap('WARMUP', 0, 2000, 800, 135);
const rest = lap('RECOVERY', 2, 250, 180, 150);
const rep = lap('ACTIVE', 1, 2000, 520, 175);

describe('effortVdot: what a run proves by its distances and times', () => {
  it('a hard run without pauses gives one value, and its warm-up does not lower it', () => {
    const vdot = vdotFromRace(5000, 1400);
    const range = effortVdot([warmup, lap('ACTIVE', 1, 5000, 1400, 175)], HARD_HR)!;
    expect(range.low).toBeCloseTo(vdot, 5);
    expect(range.high).toBeCloseTo(vdot, 5);
  });

  it('reps go from the best one alone to all of them without the pauses', () => {
    const range = effortVdot([warmup, rep, rest, rep, rest], HARD_HR)!;
    expect(range.low).toBeCloseTo(vdotFromRace(2000, 520), 5);
    expect(range.high).toBeCloseTo(vdotFromRace(4000, 1040), 5);
  });

  it('a race that starts too fast keeps its best stretch', () => {
    const km = (seconds: number) => lap('INTERVAL', undefined, 1000, seconds, 175);
    expect(effortVdot([km(270), km(270), km(270), km(400)], HARD_HR)!.low).toBeCloseTo(vdotFromRace(3000, 810), 5);
  });

  it('short reps count together, strides do not', () => {
    const short = lap('ACTIVE', 1, 680, 180, 175);
    expect(effortVdot([short, rest, short, rest, short], HARD_HR)).toEqual({ low: null, high: vdotFromRace(2040, 540) });
    const stride = lap('ACTIVE', 1, 110, 20, 175);
    expect(effortVdot(Array.from({ length: 20 }, () => [stride, rest]).flat(), HARD_HR)).toBeNull();
  });

  it('an easy run, or one without heart rate, proves nothing', () => {
    expect(effortVdot([lap('ACTIVE', 0, 6000, 2400, 140)], HARD_HR)).toBeNull();
    expect(effortVdot([{ intensityType: 'ACTIVE', distance: 5000, duration: 1400 }], HARD_HR)).toBeNull();
  });
});

describe('vdotNow: the last test, raised only by a better effort, always with a margin', () => {
  const TODAY = '2030-03-06';
  const session = (date: string, low: number | null, high: number) => ({ date, low, high, allOut: false });
  const test = (date: string, vdot: number) => ({ date, low: vdot, high: vdot, allOut: true });
  const width = (efforts: Parameters<typeof vdotNow>[0], today: string) => { const now = vdotNow(efforts, today)!; return now.high - now.low; };

  it('the last test or race sets the value, and a weaker session does not move it', () => {
    const now = vdotNow([test('2030-03-06', 44), test('2030-02-10', 46), session('2030-03-06', 40, 43)], TODAY)!;
    expect(now).toMatchObject({ vdot: 44, low: 43.5, high: 44.5, estimated: false, stale: false, from: '2030-03-06' });
  });

  it('a later session raises it only by what it proves in one go', () => {
    expect(vdotNow([test('2030-02-20', 44), session('2030-03-04', 45, 48)], TODAY)).toMatchObject({ vdot: 45, estimated: true, from: '2030-03-04' });
    expect(vdotNow([test('2030-02-20', 44), session('2030-03-04', null, 48)], TODAY)).toMatchObject({ vdot: 44, estimated: false, from: '2030-02-20' });
    expect(vdotNow([session('2030-02-10', 45, 48), test('2030-02-20', 44)], TODAY)).toMatchObject({ vdot: 44, estimated: false });
  });

  it('the margin grows every week without a new test', () => {
    const efforts = [test('2030-01-09', 44)];
    expect(width(efforts, '2030-01-09')).toBeCloseTo(1, 5);
    expect(width(efforts, '2030-02-06')).toBeCloseTo(2.6, 5);
  });

  it('a test keeps its value for 12 weeks, marked old after 6', () => {
    const efforts = [test('2030-01-09', 44), session('2030-03-30', 40, 41)];
    expect(vdotNow(efforts, '2030-02-20')).toMatchObject({ vdot: 44, stale: false });
    expect(vdotNow(efforts, '2030-02-21')).toMatchObject({ vdot: 44, stale: true });
    expect(vdotNow(efforts, '2030-04-03')).toMatchObject({ vdot: 44, stale: true });
    expect(vdotNow(efforts, '2030-04-04')).toMatchObject({ vdot: 40.5, estimated: true });
  });

  it('without a test, it is the middle of the best efforts of 6 weeks, and a weaker session does not lower it', () => {
    const now = vdotNow([session('2030-02-20', 42, 44), session('2030-03-06', 38, 39)], TODAY)!;
    expect(now).toMatchObject({ vdot: 43, estimated: true, stale: false, from: '2030-02-20' });
    expect(now.high).toBeCloseTo(44.9, 5);
  });

  it('when two sessions set the two ends, the older one sets the margin', () => {
    expect(vdotNow([session('2030-02-20', 42, 43), session('2030-03-06', 41, 45)], TODAY)).toMatchObject({ vdot: 43.5, from: '2030-02-20' });
  });

  it('an old test with nothing after it is still a test, not an estimate', () => {
    expect(vdotNow([test('2029-10-01', 44)], TODAY)).toMatchObject({ vdot: 44, estimated: false, stale: true });
  });

  it('the margin never leaves the table', () => {
    expect(vdotNow([test('2030-01-06', 20.5)], TODAY)!.low).toBe(20);
    expect(vdotNow([test('2030-01-06', 84.5)], TODAY)!.high).toBe(85);
  });

  it('short reps never raise what is proven in one go; alone, they are the only value there is', () => {
    expect(vdotNow([session('2030-02-20', 42, 42), session('2030-03-06', null, 45)], TODAY)).toMatchObject({ vdot: 43.5 });
    expect(vdotNow([session('2030-03-06', null, 45)], TODAY)).toMatchObject({ vdot: 45 });
  });

  it('forgets sessions older than 6 weeks and ignores what comes after the day', () => {
    expect(vdotNow([session('2030-01-01', 50, 52), session('2030-03-01', 40, 40), test('2030-03-07', 60)], TODAY)).toMatchObject({ vdot: 40 });
  });

  it('with no effort in 6 weeks it keeps the last value, marked old', () => {
    expect(vdotNow([session('2029-12-20', 42, 44), session('2030-01-10', 40, 41)], TODAY)).toMatchObject({ vdot: 40.5, stale: true, from: '2030-01-10' });
  });

  it('never goes up without a new run', () => {
    const efforts = [session('2030-01-01', 44, 44), session('2030-01-31', 40, 40)];
    const days = Array.from({ length: 90 }, (_, i) => addDays('2030-01-31', i));
    const values = days.map((day) => vdotNow(efforts, day)!.vdot);
    expect(values.every((v, i) => i === 0 || v <= values[i - 1]!)).toBe(true);
  });

  it('with no effort at all there is no VDOT', () => {
    expect(vdotNow([], TODAY)).toBeNull();
  });
});
