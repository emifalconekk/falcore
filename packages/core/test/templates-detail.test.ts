import { describe, expect, it } from 'vitest';
import { runTemplate } from '../src/templates';

describe('run templates with the run detail', () => {
  it('a quality session always carries its rep table', () => {
    expect(runTemplate('quality', 'a1', { surface: 'street', minutesAboveCeiling: 0 }).fixed).toEqual(['[[block series a1]]']);
  });

  it('an easy run carries its heart rate only when it spent more than 3 minutes above the ceiling', () => {
    expect(runTemplate('easy', 'a1', { surface: 'street', minutesAboveCeiling: 2 }).fixed).toEqual([]);
    expect(runTemplate('easy', 'a1', { surface: 'street', minutesAboveCeiling: 4 }).fixed).toEqual(['[[block hr a1]]']);
  });

  it('on the treadmill the heart rate is the reference, so it always shows', () => {
    expect(runTemplate('easy', 'a1', { surface: 'treadmill', minutesAboveCeiling: 0 }).fixed).toEqual(['[[block hr a1]]']);
    expect(runTemplate('quality', 'a1', { surface: 'treadmill', minutesAboveCeiling: 0 }).fixed).toEqual(['[[block series a1]]', '[[block hr a1]]']);
  });

  it('without the detail the templates stay as they were', () => {
    expect(runTemplate('quality', 'a1').fixed).toEqual([]);
    expect(runTemplate('easy', 'a1').fixed).toEqual([]);
  });
});
