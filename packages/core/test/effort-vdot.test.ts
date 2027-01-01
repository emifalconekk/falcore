import { describe, expect, it } from 'vitest';
import { effortVdot, vdotFromRace, vdotNow, type Lap } from '../src';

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

describe('vdotNow: the best efforts of the last 6 weeks', () => {
  const TODAY = '2030-03-06';
  const session = (date: string, low: number, high: number) => ({ date, low, high, allOut: false });

  it('a weaker session does not lower it, and the value is the middle of the range', () => {
    expect(vdotNow([session('2030-02-20', 42, 44), session('2030-03-04', 38, 39)], TODAY)).toEqual({ vdot: 43, low: 42, high: 44, stale: false, from: '2030-03-04' });
  });

  it('short reps never raise what is proven in one go; alone, they are the only value there is', () => {
    const shortReps = { date: '2030-03-02', low: null, high: 45, allOut: false };
    expect(vdotNow([session('2030-02-20', 42, 42), shortReps], TODAY)).toMatchObject({ low: 42, high: 45 });
    expect(vdotNow([shortReps], TODAY)).toMatchObject({ vdot: 45, low: 45, high: 45 });
  });

  it('forgets what is older than 6 weeks and ignores what comes after the day', () => {
    expect(vdotNow([session('2030-01-01', 50, 52), session('2030-03-01', 40, 40), session('2030-03-07', 60, 60)], TODAY)).toMatchObject({ low: 40, high: 40 });
  });

  it('with no effort in 6 weeks it keeps the last value, marked old', () => {
    expect(vdotNow([session('2029-12-20', 42, 44), session('2030-01-10', 40, 41)], TODAY)).toEqual({ vdot: 43, low: 42, high: 44, stale: true, from: '2030-01-10' });
  });

  it('the last test or race leaves one value, and a later session does not move it', () => {
    const test = (date: string, vdot: number) => ({ date, low: vdot, high: vdot, allOut: true });
    expect(vdotNow([test('2030-03-02', 44), test('2030-02-10', 46), session('2030-03-04', 45, 48)], TODAY)).toEqual({ vdot: 44, low: 44, high: 44, stale: false, from: '2030-03-02' });
  });

  it('with no effort at all there is no VDOT', () => {
    expect(vdotNow([], TODAY)).toBeNull();
  });
});
