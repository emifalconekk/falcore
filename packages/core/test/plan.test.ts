import { describe, expect, it } from 'vitest';
import { mondayOf, sessionsFromWeeks, stepsFor, watchName, workSpeed, type WeekPlan } from '../src/plan';

const EASY = [120, 140] as const;
const RULES = { streetTrotMinutes: 10, easyHr: EASY, treadmillWalk: 'caminata' };

// Invented plan.
const WEEKS: WeekPlan[] = [
  {
    monday: '2030-03-04',
    sessions: [
      { day: 'wed', kind: 'quality', title: 'Series 4×2\'', main: [{ kind: 'repeat', times: 4, steps: [{ kind: 'run', minutes: 2, pace: ['4:00', '4:10'], hr: [170, 180] }, { kind: 'recover', minutes: 1 }] }] },
      { day: 'sat', kind: 'long', title: 'Larga 9 km', main: [{ kind: 'run', km: 9, hr: EASY }] },
      { day: 'sun', kind: 'easy', title: 'Suave 30\'', main: [{ kind: 'run', minutes: 30, hr: EASY }] },
    ],
  },
];

describe('sessionsFromWeeks', () => {
  it('dates each session from its week Monday', () => {
    expect(sessionsFromWeeks(WEEKS).map((s) => s.date)).toEqual(['2030-03-06', '2030-03-09', '2030-03-10']);
  });
});

describe('stepsFor', () => {
  const [quality, , easy] = sessionsFromWeeks(WEEKS);

  it('street: trot warm-up, no walking, paces kept', () => {
    const steps = stepsFor(quality!, 'street', RULES);
    expect(steps[0]).toMatchObject({ kind: 'run', minutes: 10, hr: EASY });
    expect(JSON.stringify(steps)).toContain('4:00');
    expect(JSON.stringify(steps)).not.toContain('caminata');
  });

  it('treadmill: 5 min walk before and after, intervals by HR without pace', () => {
    const steps = stepsFor(quality!, 'treadmill', RULES);
    expect(steps[0]).toMatchObject({ kind: 'recover', minutes: 5 });
    expect(steps.at(-1)).toMatchObject({ kind: 'recover', minutes: 5 });
    expect(JSON.stringify(steps)).not.toContain('4:00');
  });

  it('treadmill: each step with a pace says its speed in km/h, slow to fast', () => {
    const [, repeat] = stepsFor(quality!, 'treadmill', RULES);
    expect(repeat).toMatchObject({ steps: [{ hr: [170, 180], note: '14,4–15,0 km/h' }, { kind: 'recover' }] });
  });

  it('treadmill: the speed goes before the step\'s own note', () => {
    const session = { date: '2030-03-06', kind: 'quality' as const, title: 'Umbral', main: [{ kind: 'run' as const, minutes: 8, pace: ['4:45', '4:55'] as const, note: 'sin llegar al techo' }] };
    expect(stepsFor(session, 'treadmill', RULES)[1]).toMatchObject({ note: '12,2–12,6 km/h, sin llegar al techo' });
  });

  // Easy pace 5:57–6:31/km: 10,1–9,2 km/h.
  const EASY_PACE = { fast: 357, slow: 391 };

  it('treadmill: an easy step by HR gets the easy speed to start from', () => {
    expect(stepsFor(easy!, 'treadmill', RULES, EASY_PACE)[1]).toMatchObject({ hr: EASY, note: '9,2–10,1 km/h, ajustá por FC' });
  });

  it('treadmill: a step harder than easy, or no easy pace, gets no speed', () => {
    const tempo = { date: '2030-03-06', kind: 'long' as const, title: 'Larga', main: [{ kind: 'run' as const, minutes: 15, hr: [150, 160] as const }] };
    expect(stepsFor(tempo, 'treadmill', RULES, EASY_PACE)[1]!).not.toHaveProperty('note');
    expect(stepsFor(easy!, 'treadmill', RULES)[1]!).not.toHaveProperty('note');
  });

  it('street: a quality session that already starts easy keeps that step as its only warm-up', () => {
    const reps = { kind: 'repeat' as const, times: 2, steps: [{ kind: 'run' as const, minutes: 9, hr: [160, 170] as const }, { kind: 'recover' as const, minutes: 3 }] };
    const session = { date: '2030-03-06', kind: 'quality' as const, title: "Tempo 2×9'", main: [{ kind: 'run' as const, minutes: 15, hr: EASY, note: 'suave' }, reps] };
    expect(stepsFor(session, 'street', RULES)).toEqual([{ kind: 'run', minutes: 15, hr: EASY, note: 'trote suave de calentamiento' }, reps]);
  });

  it('street: a first step harder than easy still gets the warm-up before it', () => {
    const tempo = { date: '2030-03-06', kind: 'quality' as const, title: "Tempo 20'", main: [{ kind: 'run' as const, minutes: 20, hr: [135, 160] as const }] };
    expect(stepsFor(tempo, 'street', RULES)).toHaveLength(2);
  });

  it('easy runs get no extra warm-up on the street', () => {
    expect(stepsFor(easy!, 'street', RULES)).toEqual(easy!.main);
  });
});

describe('watchName and mondayOf', () => {
  it('follows "Lugar Sesión - Día"', () => {
    expect(watchName(sessionsFromWeeks(WEEKS)[0]!, 'street')).toBe("Calle Series 4×2' - Miercoles");
  });
  it('finds the Monday of any day, Sunday included', () => {
    expect(mondayOf('2030-03-10')).toBe('2030-03-04');
    expect(mondayOf('2030-03-04')).toBe('2030-03-04');
  });
});

describe('workSpeed', () => {
  it('is the first paced work step in km/h, slow to fast, inside repeats too', () => {
    expect(workSpeed([{ kind: 'run', minutes: 10, hr: [120, 140] }, { kind: 'repeat', times: 3, steps: [{ kind: 'run', minutes: 8, pace: ['4:45', '4:55'] }, { kind: 'recover', minutes: 2 }] }]))
      .toEqual([12.2, 12.6]);
  });

  it('is null when no step has a pace', () => {
    expect(workSpeed([{ kind: 'run', minutes: 30, hr: [120, 140] }])).toBeNull();
  });
});
