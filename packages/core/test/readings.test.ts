import { describe, expect, it } from 'vitest';
import { bodyBatteryLevel, hrvStatus, restingHrStatus } from '../src/readings';

describe('hrvStatus', () => {
  it('compares today with the balanced range, edges included', () => {
    expect(hrvStatus(49, [50, 70])).toBe('low');
    expect(hrvStatus(50, [50, 70])).toBe('balanced');
    expect(hrvStatus(70, [50, 70])).toBe('balanced');
    expect(hrvStatus(71, [50, 70])).toBe('high');
  });
});

describe('restingHrStatus', () => {
  it('flags 5 lpm or more over the 7-day average', () => {
    expect(restingHrStatus(55, 51)).toBe('normal');
    expect(restingHrStatus(56, 51)).toBe('elevated');
    expect(restingHrStatus(45, 51)).toBe('normal');
  });
});

describe('bodyBatteryLevel', () => {
  it.each([[0, 'low'], [25, 'low'], [26, 'medium'], [50, 'medium'], [51, 'good'], [75, 'good'], [76, 'high'], [100, 'high']] as const)('%i is %s', (value, level) => {
    expect(bodyBatteryLevel(value)).toBe(level);
  });
});
