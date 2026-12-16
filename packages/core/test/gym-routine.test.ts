import { describe, expect, it } from 'vitest';
import { frequencyWords, volumeChange } from '../src/gym';

describe('frequencyWords', () => {
  it('says how often in words, not as a decimal', () => {
    expect(frequencyWords(2)).toBe('2 veces por semana');
    expect(frequencyWords(1)).toBe('1 vez por semana');
    expect(frequencyWords(1.4)).toBe('1 vez por semana');
    expect(frequencyWords(0.6)).toBe('1 vez cada 2 semanas');
    expect(frequencyWords(0.25)).toBe('1 vez cada 4 semanas');
    expect(frequencyWords(0)).toBe('Sin sesiones en 8 semanas');
  });
});

describe('volumeChange', () => {
  it('compares the last session with the first, in percent', () => {
    expect(volumeChange([{ volume: 1000 }, { volume: 900 }, { volume: 1150 }])).toEqual({ from: 1000, to: 1150, pct: 15 });
    expect(volumeChange([{ volume: 1080 }, { volume: 760 }])).toEqual({ from: 1080, to: 760, pct: -30 });
  });

  it('needs two sessions with volume', () => {
    expect(volumeChange([{ volume: 1000 }])).toBeNull();
    expect(volumeChange([{ volume: 0 }, { volume: 500 }])).toBeNull();
  });
});
