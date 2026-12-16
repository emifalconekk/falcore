import { describe, expect, it } from 'vitest';
import { gymStreak, runningWeekDone } from '../src/streaks';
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
