import { expect, it } from 'vitest';
import { mean } from '../src/stats';

it('averages what there is, zeros included, and has no average without data', () => {
  expect(mean([0, null, 4, undefined])).toBe(2);
  expect(mean([null])).toBeNull();
});
