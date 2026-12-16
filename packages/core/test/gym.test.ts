import { describe, expect, it } from 'vitest';
import { exerciseHistory, withCoachNote } from '../src/gym';

describe('exerciseHistory', () => {
  const sessions = [
    { date: '2030-03-01', entries: [{ id: 'sq', sets: [{ w: 60, r: 10 }, { w: 60, r: 8 }] }, { id: 'curl', sets: [{ w: 20, r: 12 }] }] },
    { date: '2030-03-08', entries: [{ id: 'sq', sets: [{ w: 62.5, r: 8 }] }] },
    { date: '2030-03-04', entries: [{ id: 'curl', sets: [{ w: 22, r: 10 }] }] },
  ];
  it('lists the sessions of one exercise, newest first, up to a limit', () => {
    expect(exerciseHistory(sessions, 'sq', 5)).toEqual([
      { date: '2030-03-08', sets: [{ w: 62.5, r: 8 }] },
      { date: '2030-03-01', sets: [{ w: 60, r: 10 }, { w: 60, r: 8 }] },
    ]);
    expect(exerciseHistory(sessions, 'curl', 1)).toEqual([{ date: '2030-03-04', sets: [{ w: 22, r: 10 }] }]);
    expect(exerciseHistory(sessions, 'none', 5)).toEqual([]);
  });
});

describe('withCoachNote', () => {
  it('adds the coach line under what Emilio wrote', () => {
    expect(withCoachNote('Asiento en 4', '2030-12-16', 'Probá 62,5 kg.')).toBe('Asiento en 4\nCoach 16/12: Probá 62,5 kg.');
  });
  it('replaces only the previous coach line', () => {
    expect(withCoachNote('Asiento en 4\nCoach 09/12: Probá 60 kg.\nAgarre cerrado', '2030-12-16', 'Probá 62,5 kg.'))
      .toBe('Asiento en 4\nAgarre cerrado\nCoach 16/12: Probá 62,5 kg.');
  });
  it('works on an empty note', () => {
    expect(withCoachNote('', '2030-01-05', 'Bajá a 8 reps.')).toBe('Coach 05/01: Bajá a 8 reps.');
  });
});
