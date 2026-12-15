import { describe, expect, it } from 'vitest';
import { DEFAULT_TODAY_CARDS, loadZone, validTodayCards } from '../src/today-cards';

describe('validTodayCards', () => {
  it('accepts known cards in any order, once each', () => {
    expect(validTodayCards(['hrv', 'run'])).toBe(true);
    expect(validTodayCards([])).toBe(true);
    expect(validTodayCards(DEFAULT_TODAY_CARDS)).toBe(true);
  });

  it.each([[['run', 'run']], [['nope']], ['run'], [[1]]])('rejects %j', (cards) => {
    expect(validTodayCards(cards)).toBe(false);
  });
});

describe('loadZone', () => {
  it('reads the acute:chronic ratio against 0.8–1.3', () => {
    expect(loadZone(0.79)).toBe('low');
    expect(loadZone(0.8)).toBe('steady');
    expect(loadZone(1.3)).toBe('steady');
    expect(loadZone(1.31)).toBe('high');
  });
});

describe('the optional cards', () => {
  it('include the week, the last run, the next race and the weight', () => {
    expect(validTodayCards(['week', 'lastRun', 'race', 'weight'])).toBe(true);
  });
});
