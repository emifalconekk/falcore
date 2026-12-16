import { describe, expect, it } from 'vitest';
import { estimate1RM, exerciseHistory, muscleGroup, sessionVolume, withCoachNote } from '../src/gym';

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


describe('estimate1RM (as openGym computes it)', () => {
  it('uses Epley, a single rep is the measurement, and refuses above 12 reps', () => {
    expect(estimate1RM(60, 10)).toBe(80);
    expect(estimate1RM(100, 1)).toBe(100);
    expect(estimate1RM(62.5, 8)).toBe(79.2);
    expect(estimate1RM(40, 13)).toBeNull();
    expect(estimate1RM(0, 10)).toBeNull();
  });
});

describe('sessionVolume', () => {
  it('adds weight times reps of every set', () => {
    expect(sessionVolume([{ id: 'a', sets: [{ w: 60, r: 10 }, { w: 60, r: 8 }] }, { id: 'b', sets: [{ w: 20, r: 12 }] }])).toBe(1320);
  });
});

describe('muscleGroup', () => {
  it('names openGym body parts in Spanish, and anything unknown as no group', () => {
    expect(muscleGroup('upper legs')).toBe('Piernas');
    expect(muscleGroup('back')).toBe('Espalda');
    expect(muscleGroup(undefined)).toBe('Sin grupo');
    expect(muscleGroup('tail')).toBe('Sin grupo');
  });
});
