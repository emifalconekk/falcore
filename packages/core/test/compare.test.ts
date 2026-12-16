import { describe, expect, it } from 'vitest';
import { compareGroups } from '../src/compare';

describe('compareGroups', () => {
  it('a small difference, inside the normal variation, is not clear', () => {
    const result = compareGroups([
      { label: 'Bien', values: [60, 65, 70, 62, 68] },
      { label: 'Mal', values: [58, 66, 69, 61, 64] },
    ]);
    expect(result.verdict).toBe('unclear');
    expect(result.groups.map((g) => g.n)).toEqual([5, 5]);
  });

  it('a difference bigger than the normal variation is clear', () => {
    const result = compareGroups([
      { label: 'Bien', values: [70, 72, 71, 73, 69] },
      { label: 'Mal', values: [60, 61, 59, 62, 58] },
    ]);
    expect(result).toEqual({ verdict: 'clear', groups: [{ label: 'Bien', n: 5, mean: 71 }, { label: 'Mal', n: 5, mean: 60 }] });
  });

  it('a group with fewer than 5 cases is not compared', () => {
    const result = compareGroups([
      { label: 'Bien', values: [70, 72, 71, 73, 69] },
      { label: 'Mal', values: [50, 51, 52, 53] },
    ]);
    expect(result.verdict).toBe('few');
    expect(result.groups[1]).toEqual({ label: 'Mal', n: 4, mean: null });
  });

  it('with three groups, compares only those with enough cases', () => {
    const result = compareGroups([
      { label: 'A', values: [70, 72, 71, 73, 69] },
      { label: 'B', values: [1] },
      { label: 'C', values: [60, 61, 59, 62, 58] },
    ]);
    expect(result.verdict).toBe('clear');
  });
});
