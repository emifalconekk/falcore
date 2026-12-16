import { describe, expect, it } from 'vitest';
import { raceAttempts, vdotReachDate } from '../src/race-goal';

describe('vdotReachDate', () => {
  const weekly = (values: number[]) => values.map((vdot, i) => ({ date: `2030-01-${String(6 + i * 7).padStart(2, '0')}`, vdot }));
  it('projects the current weekly gain to the VDOT the goal needs', () => {
    // +0.5 a week, 2 short of 44 → 4 weeks after today.
    expect(vdotReachDate(weekly([40, 40.5, 41, 41.5, 42]), 44, '2030-02-03')).toBe('2030-03-03');
  });
  it('is today when already there, and null when not improving', () => {
    expect(vdotReachDate(weekly([44, 44.5]), 44, '2030-02-03')).toBe('2030-02-03');
    expect(vdotReachDate(weekly([42, 41.8, 41.9, 41.7]), 44, '2030-02-03')).toBeNull();
    expect(vdotReachDate(weekly([42]), 44, '2030-02-03')).toBeNull();
  });
  it('uses only the last 8 weeks', () => {
    expect(vdotReachDate(weekly([30, 32, 34, 40, 40.5, 41, 41.5, 42, 42.5, 43, 43.5]), 44, '2030-03-17')).toBe('2030-03-24');
  });
});

describe('raceAttempts', () => {
  const goal = { distanceM: 5000, targetSec: 1320, surface: 'street' as const };
  const runs = [
    { date: '2030-01-10', distanceM: 5020, durationSec: 1400, surface: 'street' as const },
    { date: '2030-02-10', distanceM: 5000, durationSec: 1315, surface: 'street' as const },
    { date: '2030-02-12', distanceM: 5000, durationSec: 1200, surface: 'treadmill' as const },
    { date: '2030-02-14', distanceM: 8000, durationSec: 2400, surface: 'street' as const },
  ];
  it('lists runs at the goal distance and surface, timed to the exact distance, and when it was reached', () => {
    const { attempts, achievedOn } = raceAttempts(goal, runs);
    expect(attempts).toEqual([{ date: '2030-01-10', timeSec: 1394 }, { date: '2030-02-10', timeSec: 1315 }]);
    expect(achievedOn).toBe('2030-02-10');
  });
  it('is not reached while every attempt is slower', () => {
    expect(raceAttempts({ ...goal, targetSec: 1300 }, runs).achievedOn).toBeNull();
  });
});
