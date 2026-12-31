import { describe, expect, it } from 'vitest';
import { parseWorkout } from '../src/index';

const MAX_HR = 195;
const progressive = {
  date: '2030-03-04', kind: 'quality', title: "Progresivo 35'", surface: 'street',
  steps: [{ kind: 'run', minutes: 15, hr: [150, 162] }, { kind: 'run', minutes: 8, hr: [125, 145], note: 'trote suave' }],
};
const withSteps = (steps: unknown) => parseWorkout({ ...progressive, steps }, MAX_HR);

describe('parseWorkout', () => {
  it('keeps a valid session as plan data', () => {
    expect(parseWorkout(progressive, MAX_HR)).toEqual({
      ok: true,
      workout: { date: '2030-03-04', kind: 'quality', title: "Progresivo 35'", surface: 'street', main: progressive.steps },
    });
  });

  it('keeps repeats and puts a pace fast to slow, as the plan writes it', () => {
    const parsed = withSteps([{ kind: 'repeat', times: 5, steps: [{ kind: 'run', minutes: 3, pace: ['4:30', '4:20'] }, { kind: 'recover', minutes: 2 }] }]);
    expect(parsed.ok && parsed.workout.main).toEqual([
      { kind: 'repeat', times: 5, steps: [{ kind: 'run', minutes: 3, pace: ['4:20', '4:30'] }, { kind: 'recover', minutes: 2 }] },
    ]);
  });

  it.each([["Calle Tempo 2×9' - Martes", "Tempo 2×9'"], ["Cinta Suave 30' - Miércoles", "Suave 30'"], ['Progresivo - final firme', 'Progresivo - final firme']])(
    'keeps only the session in the title: %s', (title, expected) => {
      const parsed = parseWorkout({ ...progressive, title }, MAX_HR);
      expect(parsed.ok && parsed.workout.title).toBe(expected);
    });

  it('drops fields it does not know', () => {
    const parsed = withSteps([{ kind: 'run', minutes: 30, hr: [125, 145], power: 200 }]);
    expect(parsed.ok && parsed.workout.main).toEqual([{ kind: 'run', minutes: 30, hr: [125, 145] }]);
  });

  it.each([
    ['no steps', []],
    ['a step that is not an object', ['30 min']],
    ['a run without a target', [{ kind: 'run', minutes: 30 }]],
    ['a step without a length', [{ kind: 'run', hr: [125, 145] }]],
    ['both minutes and km', [{ kind: 'run', minutes: 30, km: 5, hr: [125, 145] }]],
    ['a heart rate over the maximum', [{ kind: 'run', minutes: 30, hr: [180, 210] }]],
    ['a heart rate upside down', [{ kind: 'run', minutes: 30, hr: [150, 130] }]],
    ['a pace nobody runs', [{ kind: 'run', minutes: 3, pace: ['1:20', '1:30'] }]],
    ['a repeat inside a repeat', [{ kind: 'repeat', times: 2, steps: [{ kind: 'repeat', times: 2, steps: [] }] }]],
    ['too long', [{ kind: 'repeat', times: 10, steps: [{ kind: 'run', minutes: 20, hr: [125, 145] }] }]],
  ])('says why it rejects %s', (_name, steps) => {
    const parsed = withSteps(steps);
    expect(parsed.ok).toBe(false);
    expect(!parsed.ok && parsed.reason.length).toBeGreaterThan(5);
  });

  it.each([['kind', 'test'], ['surface', 'track'], ['title', ''], ['title', 'a'.repeat(41)], ['date', '2030-02-31']])('rejects %s = "%s"', (field, value) => {
    expect(parseWorkout({ ...progressive, [field]: value }, MAX_HR).ok).toBe(false);
  });
});
