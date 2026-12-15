import { describe, expect, it } from 'vitest';
import { seasonOf } from '../src/season';

describe('seasonOf', () => {
  it('follows the southern hemisphere by month', () => {
    expect(seasonOf(new Date('2030-12-15T15:00:00Z'))).toBe('summer');
    expect(seasonOf(new Date('2030-01-15T15:00:00Z'))).toBe('summer');
    expect(seasonOf(new Date('2030-02-15T15:00:00Z'))).toBe('summer');
    expect(seasonOf(new Date('2030-03-15T15:00:00Z'))).toBe('autumn');
    expect(seasonOf(new Date('2030-05-15T15:00:00Z'))).toBe('autumn');
    expect(seasonOf(new Date('2030-06-15T15:00:00Z'))).toBe('winter');
    expect(seasonOf(new Date('2030-08-15T15:00:00Z'))).toBe('winter');
    expect(seasonOf(new Date('2030-09-15T15:00:00Z'))).toBe('spring');
    expect(seasonOf(new Date('2030-11-15T15:00:00Z'))).toBe('spring');
  });

  it('uses the date in Montevideo, not in UTC', () => {
    // 01:00 UTC on March 1st is still 22:00 on February 28th in Montevideo (UTC−3).
    expect(seasonOf(new Date('2030-03-01T01:00:00Z'))).toBe('summer');
    expect(seasonOf(new Date('2030-03-01T03:00:00Z'))).toBe('autumn');
  });
});
