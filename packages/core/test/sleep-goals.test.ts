import { describe, expect, it } from 'vitest';
import { meanClock, nightMeetsGoal, sleepGoalProgress, validSleepTarget, type GoalNight } from '../src/sleep-goals';

const night = (date: string, start: string | null, end: string | null, hours: number | null, score: number | null): GoalNight => ({ date, start, end, hours, score });

describe('nightMeetsGoal', () => {
  it('reads bedtime across midnight: 23:50 is before 00:30, 01:10 is after', () => {
    expect(nightMeetsGoal({ kind: 'bedtime', target: '00:30' }, night('d', '23:50', '07:00', 7, 80), null)).toBe(true);
    expect(nightMeetsGoal({ kind: 'bedtime', target: '00:30' }, night('d', '01:10', '08:00', 7, 80), null)).toBe(false);
  });

  it('checks wake time, hours and score against their target', () => {
    const n = night('d', '00:10', '07:55', 7.5, 78);
    expect(nightMeetsGoal({ kind: 'wake', target: '08:00' }, n, null)).toBe(true);
    expect(nightMeetsGoal({ kind: 'hours', target: 8 }, n, null)).toBe(false);
    expect(nightMeetsGoal({ kind: 'score', target: 78 }, n, null)).toBe(true);
  });

  it('counts regularity as falling asleep within the window of your usual time', () => {
    expect(nightMeetsGoal({ kind: 'regularity', target: 30 }, night('d', '00:20', '08:00', 7, 80), '23:55')).toBe(true);
    expect(nightMeetsGoal({ kind: 'regularity', target: 30 }, night('d', '00:40', '08:00', 7, 80), '23:55')).toBe(false);
  });

  it('is unknown when the night lacks the number', () => {
    expect(nightMeetsGoal({ kind: 'score', target: 80 }, night('d', null, null, null, null), null)).toBeNull();
    expect(nightMeetsGoal({ kind: 'regularity', target: 30 }, night('d', '00:20', null, null, null), null)).toBeNull();
  });
});

describe('sleepGoalProgress', () => {
  it('gives the last 7 nights, how many met, and the streak up to last night', () => {
    const nights = [
      night('2030-03-01', null, '09:00', 7, 70),
      night('2030-03-02', null, '07:30', 7, 70),
      night('2030-03-03', null, '08:30', 7, 70),
      night('2030-03-04', null, null, null, null),
      night('2030-03-05', null, '07:45', 7, 70),
      night('2030-03-06', null, '07:50', 7, 70),
      night('2030-03-07', null, '07:59', 7, 70),
      night('2030-03-08', null, '08:00', 7, 70),
    ];
    const progress = sleepGoalProgress({ kind: 'wake', target: '08:00' }, nights);
    expect(progress.week.map((d) => d.met)).toEqual([true, false, null, true, true, true, true]);
    expect(progress).toMatchObject({ met: 5, nights: 6, streak: 4 });
  });
});

describe('meanClock', () => {
  it('averages times around midnight as the same evening', () => {
    expect(meanClock(['23:50', '00:10'])).toBe('00:00');
    expect(meanClock([null])).toBeNull();
  });
});

describe('validSleepTarget', () => {
  it.each([
    ['bedtime', '00:30', true], ['wake', '25:00', false], ['hours', 7.5, true], ['hours', 20, false],
    ['score', 80, true], ['score', 80.5, false], ['regularity', 30, true], ['regularity', 'x', false],
  ] as const)('%s %s → %s', (kind, target, ok) => {
    expect(validSleepTarget(kind, target)).toBe(ok);
  });
});
