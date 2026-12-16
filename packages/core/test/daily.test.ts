import { describe, expect, it } from 'vitest';
import { gymStreak, runningWeekDone, wakeStreak } from '../src/streaks';
import { sleepSchedule } from '../src/sleep-plan';
import { bestRunWindow } from '../src/best-hour';

describe('streaks', () => {
  it('a running week counts when quality and long are done (one easy may be missing)', () => {
    expect(runningWeekDone([{ kind: 'quality', done: true }, { kind: 'long', done: true }, { kind: 'easy', done: false }, { kind: 'easy', done: true }])).toBe(true);
    expect(runningWeekDone([{ kind: 'quality', done: true }, { kind: 'long', done: false }])).toBe(false);
    expect(runningWeekDone([{ kind: 'quality', done: true }, { kind: 'long', done: true }, { kind: 'easy', done: false }, { kind: 'easy', done: false }])).toBe(false);
  });

  it('gym streak counts consecutive weeks with at least 4 of 5 sessions', () => {
    expect(gymStreak([5, 4, 3, 4])).toBe(2);
    expect(gymStreak([2])).toBe(0);
  });

  it('wake streak counts consecutive days up to 08:15, newest first', () => {
    expect(wakeStreak(['07:58', '08:10', '09:30', '08:00'])).toBe(2);
  });
});

describe('sleepSchedule', () => {
  it('moves bedtime 20 minutes earlier every 3 days until 23:30, wake fixed at 08:00', () => {
    const s0 = sleepSchedule({ startBedtime: '01:30', startDate: '2026-12-01', today: '2026-12-01' });
    expect(s0).toEqual({ wake: '08:00', bedtime: '01:30', phoneDown: '01:00', reachedGoal: false });
    expect(sleepSchedule({ startBedtime: '01:30', startDate: '2026-12-01', today: '2026-12-04' }).bedtime).toBe('01:10');
    expect(sleepSchedule({ startBedtime: '01:30', startDate: '2026-12-01', today: '2027-01-30' })).toMatchObject({ bedtime: '23:30', reachedGoal: true });
  });
});

describe('bestRunWindow', () => {
  const hour = (h: number, temp: number) => ({ time: `2026-12-11T${String(h).padStart(2, '0')}:00`, tempC: temp, precipProb: 0 });
  it('picks the coolest allowed hour, never midday', () => {
    const hours = [hour(7, 19), hour(8, 21), hour(13, 30), hour(20, 24), hour(21, 22), hour(22, 21)];
    expect(bestRunWindow(hours)?.time).toBe('2026-12-11T07:00');
  });
  it('avoids likely rain when there is an option', () => {
    const hours = [{ ...hour(7, 18), precipProb: 80 }, hour(21, 22)];
    expect(bestRunWindow(hours)?.time).toBe('2026-12-11T21:00');
  });
  it('returns null when no allowed hour remains', () => {
    expect(bestRunWindow([hour(13, 25)])).toBeNull();
  });
});
