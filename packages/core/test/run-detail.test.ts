import { describe, expect, it } from 'vitest';
import { minutesAbove, paceAtHr, readSamples, segmentsOf, steadyHr, type Lap } from '../src/run-detail';

const lap = (intensityType: string, wktStepIndex: number, duration: number, distance: number, averageHR: number, maxHR: number): Lap =>
  ({ intensityType, wktStepIndex, duration, distance, averageHR, maxHR });

describe('segmentsOf', () => {
  it('joins the watch laps of each workout step, so a 10-minute rep split by auto-lap is one rep', () => {
    const segments = segmentsOf([
      lap('WARMUP', 0, 380, 1000, 140, 151), lap('WARMUP', 0, 340, 850, 150, 159),
      lap('ACTIVE', 1, 300, 1000, 172, 177), lap('ACTIVE', 1, 300, 1000, 180, 185),
      lap('RECOVERY', 2, 120, 170, 165, 184),
      lap('ACTIVE', 1, 600, 2000, 184, 191),
      lap('COOLDOWN', 4, 1, 3, 158, 158),
    ]);
    expect(segments.map((s) => s.kind)).toEqual(['warmup', 'work', 'rest', 'work', 'cooldown']);
    expect(segments[1]).toEqual({ kind: 'work', start: 720, seconds: 600, meters: 2000, avgHr: 176, maxHr: 185 });
    expect(segments[3]!.start).toBe(1440);
  });
});

describe('per-second samples', () => {
  const samples = Array.from({ length: 600 }, (_, t) => ({ t, hr: t < 120 ? 120 + t / 4 : 150, speed: 3 }));

  it('reads Garmin columns by name, one sample every 5 seconds', () => {
    const raw = { metrics: ['sumElapsedDuration', 'directHeartRate', 'directSpeed', 'directGradeAdjustedSpeed'], rows: Array.from({ length: 12 }, (_, i) => [i, 100 + i, 3, 3.1]) };
    expect(readSamples(raw)).toEqual([{ t: 0, hr: 100, speed: 3 }, { t: 5, hr: 105, speed: 3 }, { t: 10, hr: 110, speed: 3 }]);
    expect(readSamples([{ sumElapsedDuration: 0, directHeartRate: 99, directSpeed: 2 }])).toEqual([{ t: 0, hr: 99, speed: 2 }]);
    expect(readSamples('nope')).toEqual([]);
  });

  it('a rep\'s steady heart rate leaves out its first 2 minutes of ramp; a rep shorter than that has none', () => {
    expect(steadyHr(samples, 0, 600)).toBe(150);
    expect(steadyHr(samples, 0, 100)).toBeNull();
  });

  it('minutes above a ceiling', () => {
    expect(minutesAbove(samples, 140)).toBeCloseTo((600 - 80) / 60, 0);
  });

  it('pace at a fixed heart rate: the median pace while within 3 bpm of it, after the first 10 minutes', () => {
    const run = Array.from({ length: 1800 }, (_, t) => ({ t, hr: t < 600 ? 160 : t % 2 ? 140 : 150, speed: t % 2 ? 2.5 : 3 }));
    expect(paceAtHr(run, 140)).toBe(400);
    expect(paceAtHr(run, 170)).toBeNull();
  });
});
