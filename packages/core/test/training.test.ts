import { describe, expect, it } from 'vitest';
import { efficiencyFactor, kmhFromPace, paceAtHeartRate, trainingPaces, zoneOf } from '../src/training';
import { effectiveVdot, vdotShape } from '../src/vdot-shape';
import { longRunCapKm } from '../src/long-run';
import { loadSeries } from '../src/load';

describe('zoneOf', () => {
  const floors = [120, 140, 160, 175] as const;
  it('places a heart rate in the zone whose floor it reaches', () => {
    expect(zoneOf(119, floors)).toBe(1);
    expect(zoneOf(120, floors)).toBe(2);
    expect(zoneOf(139, floors)).toBe(2);
    expect(zoneOf(150, floors)).toBe(3);
    expect(zoneOf(160, floors)).toBe(4);
    expect(zoneOf(180, floors)).toBe(5);
  });
});

describe('trainingPaces', () => {
  it('matches Daniels for VDOT 50 within 5 s/km', () => {
    const p = trainingPaces(50);
    expect(Math.abs(p.threshold - 255)).toBeLessThan(5);
    expect(Math.abs(p.interval - 235)).toBeLessThan(5);
    expect(Math.abs(p.marathon - 271)).toBeLessThan(5);
    expect(p.easy.slow).toBeGreaterThan(p.easy.fast);
  });

  it('converts pace to treadmill km/h', () => {
    expect(kmhFromPace(300)).toBeCloseTo(12, 5);
  });
});

describe('paceAtHeartRate', () => {
  it('scales each easy run to the target HR and takes the median', () => {
    const runs = [
      { paceSecPerKm: 400, avgHr: 145 },
      { paceSecPerKm: 380, avgHr: 152 },
      { paceSecPerKm: 420, avgHr: 138 },
    ];
    const pace = paceAtHeartRate(runs, 145, [130, 160])!;
    expect(pace).toBeGreaterThan(390);
    expect(pace).toBeLessThan(405);
  });

  it('ignores runs outside the easy band and returns null without data', () => {
    expect(paceAtHeartRate([{ paceSecPerKm: 280, avgHr: 180 }], 145, [130, 160])).toBeNull();
  });
});

describe('efficiencyFactor', () => {
  const easy = { distanceM: 5600, durationSec: 40 * 60, avgHr: 140, maxHr: 155 };
  const ef = (values: Partial<typeof easy> = {}) => efficiencyFactor({ ...easy, ...values }, [125, 145], 165);

  it('is meters per minute over the average heart rate', () => {
    expect(ef()).toBeCloseTo(1);
  });

  it.each([['above the easy band', { avgHr: 150 }], ['below it', { avgHr: 120 }], ['with reps or strides', { maxHr: 165 }], ['too short to settle', { durationSec: 19 * 60 }]])(
    'leaves out a run %s', (_name, values) => {
      expect(ef(values)).toBeNull();
    });
});

describe('effectiveVdot', () => {
  it('estimates VDOT from pace and heart rate (Swain %HRmax to %VO2max)', () => {
    const v = effectiveVdot({ distanceM: 8000, durationSec: 8 * 380, avgHr: 150 }, 202);
    expect(v).toBeGreaterThan(38);
    expect(v).toBeLessThan(48);
  });

  it('returns null for very short runs or missing HR', () => {
    expect(effectiveVdot({ distanceM: 800, durationSec: 240, avgHr: 150 }, 202)).toBeNull();
    expect(effectiveVdot({ distanceM: 5000, durationSec: 1800, avgHr: null }, 202)).toBeNull();
  });
});

describe('vdotShape', () => {
  it('is the duration-weighted mean of the last 30 days times the calibration factor', () => {
    const today = '2026-12-11';
    const shape = vdotShape(
      [
        { date: '2026-12-10', vdot: 42, durationSec: 3600 },
        { date: '2026-12-01', vdot: 40, durationSec: 1800 },
        { date: '2026-10-01', vdot: 60, durationSec: 3600 },
      ],
      today,
      1,
    );
    expect(shape).toBeCloseTo((42 * 2 + 40) / 3, 5);
  });
});

describe('longRunCapKm', () => {
  it('allows at most 10 % over the longest run of the last 30 days', () => {
    const runs = [
      { date: '2026-12-06', distanceKm: 7.6 },
      { date: '2026-12-09', distanceKm: 5 },
      { date: '2026-10-01', distanceKm: 15 },
    ];
    expect(longRunCapKm(runs, '2026-12-11')).toBeCloseTo(8.36, 2);
  });
});

describe('loadSeries', () => {
  it('computes acute (7 d) and chronic (42 d) load and their ratio', () => {
    const days = Array.from({ length: 60 }, (_, i) => ({ date: `d${i}`, load: 50 }));
    const last = loadSeries(days).at(-1)!;
    expect(last.acute).toBeCloseTo(50, 0);
    expect(last.chronic).toBeGreaterThan(35);
    expect(last.ratio).toBeGreaterThan(1);
    expect(last.ratio).toBeLessThan(1.5);
  });
});
