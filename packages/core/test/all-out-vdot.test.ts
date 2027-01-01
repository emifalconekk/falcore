import { describe, expect, it } from 'vitest';
import { allOutVdot, vdotFromRace, type Lap } from '../src';

const lap = (intensityType: string, wktStepIndex: number, distance: number, duration: number): Lap => ({ intensityType, wktStepIndex, distance, duration });

describe('allOutVdot: a test or a race by its real distance and time', () => {
  it('a 5K in 20:00 after an easy trot gives the VDOT of the table', () => {
    const laps = [lap('WARMUP', 0, 2000, 720), ...Array.from({ length: 5 }, () => lap('INTERVAL', 1, 1000, 240)), lap('COOLDOWN', 2, 800, 300)];
    expect(allOutVdot(laps)).toBeCloseTo(49.8, 1);
  });

  it('takes the hard part when the trot was recorded as work', () => {
    expect(allOutVdot([lap('ACTIVE', 0, 2000, 780), lap('ACTIVE', 1, 3000, 690)])).toBeCloseTo(vdotFromRace(3000, 690), 5);
  });

  it('leaves out a trot marked by hand in a run without a workout', () => {
    const plain = (distance: number, duration: number): Lap => ({ intensityType: 'INTERVAL', distance, duration });
    expect(allOutVdot([plain(2000, 780), plain(5000, 1200)])).toBeCloseTo(vdotFromRace(5000, 1200), 5);
  });

  it('counts an effort split in two steps as one', () => {
    expect(allOutVdot([lap('WARMUP', 0, 2000, 780), lap('INTERVAL', 1, 3000, 735), lap('INTERVAL', 2, 2000, 465)])).toBeCloseTo(vdotFromRace(5000, 1200), 5);
  });

  it('a race that slows down at the end counts to the finish line', () => {
    const km = (seconds: number): Lap => ({ intensityType: 'INTERVAL', distance: 1000, duration: seconds });
    const faded = [...Array.from({ length: 5 }, () => km(280)), ...Array.from({ length: 5 }, () => km(310))];
    expect(allOutVdot(faded, 10000)).toBeCloseTo(vdotFromRace(10000, 2950), 5);
    expect(allOutVdot(faded)).toBeCloseTo(vdotFromRace(10000, 2950), 5);
  });

  it('a race leaves out the trot before and after it when the watch never stopped', () => {
    const plain = (distance: number, duration: number): Lap => ({ intensityType: 'INTERVAL', distance, duration });
    expect(allOutVdot([plain(2000, 780), plain(5000, 1200), plain(1000, 400)], 5000)).toBeCloseTo(vdotFromRace(5000, 1200), 5);
  });

  it('a race left halfway has no value', () => {
    expect(allOutVdot([{ intensityType: 'INTERVAL', distance: 6000, duration: 1700 }], 10000)).toBeNull();
  });

  it('leaves out the trot home once the watch workout is over', () => {
    expect(allOutVdot([lap('WARMUP', 0, 2000, 780), lap('ACTIVE', 1, 5000, 1200), { intensityType: 'ACTIVE', distance: 1500, duration: 600 }])).toBeCloseTo(vdotFromRace(5000, 1200), 5);
  });

  it('takes a marathon that the GPS measured a little long', () => {
    expect(allOutVdot([lap('INTERVAL', 0, 42500, 12600)], 42195)).toBeCloseTo(vdotFromRace(42195, 12600), 5);
  });

  it('has no value outside the table, as with a very slow jog', () => {
    expect(allOutVdot([lap('INTERVAL', 0, 2000, 1020)])).toBeNull();
  });

  it('has no value without a hard part of 1500 m or more', () => {
    expect(allOutVdot([])).toBeNull();
    expect(allOutVdot([lap('WARMUP', 0, 3000, 900), lap('INTERVAL', 1, 400, 80)])).toBeNull();
  });
});
