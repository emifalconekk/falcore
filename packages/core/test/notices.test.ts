import { describe, expect, it } from 'vitest';
import { bedtimeReminder, recoveryAlerts, targetBedtime, type RecoveryFacts } from '../src/index';

const calm: RecoveryFacts = { hrvWeekly: 60, hrvRange: [50, 70], sleepScores: [82, 55, 78], loadRatio: 1.1 };

describe('recovery alerts', () => {
  it('stays quiet when nothing stands out, even after one bad night', () => {
    expect(recoveryAlerts(calm)).toEqual([]);
  });
  it('warns when the weekly HRV drops under your range, not at its edge', () => {
    expect(recoveryAlerts({ ...calm, hrvWeekly: 50 })).toEqual([]);
    expect(recoveryAlerts({ ...calm, hrvWeekly: 49 })).toEqual(['hrv']);
  });
  it('warns after three poor nights in a row', () => {
    expect(recoveryAlerts({ ...calm, sleepScores: [59, 40, 55] })).toEqual(['sleep']);
    expect(recoveryAlerts({ ...calm, sleepScores: [59, 60, 55] })).toEqual([]);
    expect(recoveryAlerts({ ...calm, sleepScores: [59, null, 55] })).toEqual([]);
    expect(recoveryAlerts({ ...calm, sleepScores: [40, 40] })).toEqual([]);
  });
  it('looks only at the last three nights', () => {
    expect(recoveryAlerts({ ...calm, sleepScores: [90, 59, 40, 55] })).toEqual(['sleep']);
  });
  it('warns when the load is over the steady band', () => {
    expect(recoveryAlerts({ ...calm, loadRatio: 1.3 })).toEqual([]);
    expect(recoveryAlerts({ ...calm, loadRatio: 1.31 })).toEqual(['load']);
  });
  it('says nothing about what it has no data for', () => {
    expect(recoveryAlerts({ hrvWeekly: null, hrvRange: null, sleepScores: [], loadRatio: null })).toEqual([]);
  });
});

describe('bedtime reminder', () => {
  it('is due during the hour before the bedtime goal, with the minutes left', () => {
    expect(bedtimeReminder('23:30', '22:29')).toBeNull();
    expect(bedtimeReminder('23:30', '22:30')).toBe(60);
    expect(bedtimeReminder('23:30', '23:00')).toBe(30);
    expect(bedtimeReminder('23:30', '23:30')).toBeNull();
  });
  it('works across midnight', () => {
    expect(bedtimeReminder('00:15', '23:30')).toBe(45);
    expect(bedtimeReminder('00:15', '00:00')).toBe(15);
    expect(bedtimeReminder('00:15', '12:00')).toBeNull();
  });
});

describe('target bedtime', () => {
  it('is the bedtime goal when there is one', () => {
    expect(targetBedtime([{ kind: 'bedtime', target: '23:30' }, { kind: 'wake', target: '08:00' }, { kind: 'hours', target: 7 }])).toBe('23:30');
  });
  it('else leaves the hours goal before waking up', () => {
    expect(targetBedtime([{ kind: 'wake', target: '08:00' }, { kind: 'hours', target: 7 }])).toBe('01:00');
    expect(targetBedtime([{ kind: 'wake', target: '07:00' }, { kind: 'hours', target: 7.5 }])).toBe('23:30');
  });
  it('needs both to work it out', () => {
    expect(targetBedtime([{ kind: 'wake', target: '08:00' }])).toBeNull();
    expect(targetBedtime([{ kind: 'hours', target: 7 }])).toBeNull();
  });
});
