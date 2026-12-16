import { describe, expect, it } from 'vitest';
import { vdotNow } from '../src/vdot-shape';

const TODAY = '2030-03-06';

describe('vdotNow: only quality sessions, tests and races of the last 6 weeks count', () => {
  it('an easy run after a threshold session does not move it', () => {
    const threshold = { date: '2030-03-02', vdot: 45, durationSec: 3000, counts: true };
    const easy = { date: '2030-03-05', vdot: 39, durationSec: 3600, counts: false };
    expect(vdotNow([threshold], TODAY, 1)).toEqual({ vdot: 45, stale: false, from: '2030-03-02' });
    expect(vdotNow([threshold, easy], TODAY, 1)).toEqual({ vdot: 45, stale: false, from: '2030-03-02' });
  });

  it('weighs the quality sessions of the 6 weeks by duration and applies the calibration', () => {
    const now = vdotNow([
      { date: '2030-02-01', vdot: 40, durationSec: 1000, counts: true }, // 33 days: inside 6 weeks
      { date: '2030-03-01', vdot: 46, durationSec: 3000, counts: true },
      { date: '2030-01-01', vdot: 60, durationSec: 9000, counts: true }, // older than 6 weeks
    ], TODAY, 0.5);
    expect(now!.vdot).toBeCloseTo(((40 * 1000 + 46 * 3000) / 4000) * 0.5, 5);
    expect(now!.stale).toBe(false);
  });

  it('with only easy runs in 6 weeks, it uses the last quality session and says it is old', () => {
    expect(vdotNow([
      { date: '2030-01-10', vdot: 44, durationSec: 3000, counts: true },
      { date: '2029-12-01', vdot: 41, durationSec: 3000, counts: true },
      { date: '2030-03-04', vdot: 38, durationSec: 3600, counts: false },
    ], TODAY, 1)).toEqual({ vdot: 44, stale: true, from: '2030-01-10' });
  });

  it('with no quality session ever, it falls back to all runs of the last 30 days, marked old', () => {
    const now = vdotNow([{ date: '2030-03-04', vdot: 40, durationSec: 3600, counts: false }], TODAY, 1);
    expect(now).toEqual({ vdot: 40, stale: true, from: null });
  });

  it('with nothing at all, there is no VDOT', () => {
    expect(vdotNow([], TODAY, 1)).toBeNull();
  });
});
