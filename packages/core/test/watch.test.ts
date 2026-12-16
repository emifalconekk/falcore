import { describe, expect, it } from 'vitest';
import { watchSteps } from '../src/watch';

describe('watchSteps', () => {
  it('turns a street quality session into warm-up, a repeat and its targets', () => {
    expect(
      watchSteps([
        { kind: 'run', minutes: 10, hr: [120, 140], note: 'trote suave de calentamiento' },
        { kind: 'repeat', times: 5, steps: [{ kind: 'run', minutes: 3, pace: ['4:20', '4:30'] }, { kind: 'recover', minutes: 2 }] },
      ]),
    ).toEqual([
      { type: 'warmup', seconds: 600, target: { type: 'heart_rate', min: 120, max: 140 }, note: 'trote suave de calentamiento' },
      {
        type: 'repeat',
        iterations: 5,
        steps: [
          { type: 'interval', seconds: 180, target: { type: 'pace', min: '4:30', max: '4:20' } },
          { type: 'recovery', seconds: 120, target: { type: 'none' } },
        ],
      },
    ]);
  });

  it('makes the treadmill walks a warm-up and a cool-down, and keeps distances in meters', () => {
    const steps = watchSteps([
      { kind: 'recover', minutes: 5, note: 'caminata' },
      { kind: 'run', km: 6.5, hr: [130, 150] },
      { kind: 'recover', minutes: 5, note: 'caminata' },
    ]);
    expect(steps.map((s) => s.type)).toEqual(['warmup', 'interval', 'cooldown']);
    expect(steps[1]).toMatchObject({ meters: 6500 });
  });

  // Invented zones: Z2 125–144, Z3 145–164, Z4 165–179, Z5 180–195.
  const ZONES = { floors: [125, 145, 165, 180] as const, maxHr: 195 };

  it('alarms on the whole zone around a narrower plan window, and the note says what to aim for', () => {
    const [step] = watchSteps([{ kind: 'run', minutes: 8, hr: [168, 175], note: '12,2–12,6 km/h' }], ZONES);
    expect(step).toMatchObject({ target: { type: 'heart_rate', min: 165, max: 179 }, note: '12,2–12,6 km/h, apuntá a 168–175' });
  });

  it('a window that is already its zone needs no note', () => {
    const [step] = watchSteps([{ kind: 'run', minutes: 30, hr: [125, 144] }], ZONES);
    expect(step).toEqual({ type: 'interval', seconds: 1800, target: { type: 'heart_rate', min: 125, max: 144 } });
  });

  it('a window across two zones alarms on both, up to max HR in zone 5', () => {
    const [step] = watchSteps([{ kind: 'run', minutes: 3, hr: [175, 185] }], ZONES);
    expect(step).toMatchObject({ target: { min: 165, max: 195 }, note: 'apuntá a 175–185' });
  });
});
