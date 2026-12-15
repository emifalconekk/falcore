import { describe, expect, it } from 'vitest';
import { openingFor } from '../src/coach/topics';

describe('openingFor', () => {
  it.each(['hrv', 'fc', 'battery', 'sueno', 'vdot', 'load', 'steps'])('opens a chat about %s with a title and a question', (topic) => {
    const opening = openingFor(topic);
    expect(opening?.title).toBeTruthy();
    expect(opening?.text).toMatch(/\?$/);
  });

  it('keeps the walk request', () => {
    expect(openingFor('caminata')).toEqual({ title: 'Caminata', text: 'Me faltan calorías para la meta de hoy. Armame una caminata suave que no me canse para mañana.' });
  });

  it('ignores anything else', () => {
    expect(openingFor('otra cosa')).toBeNull();
    expect(openingFor(3)).toBeNull();
  });
});

describe('openingFor the optional cards', () => {
  it.each(['calories', 'week', 'lastRun', 'race', 'weight'])('opens a chat about %s', (topic) => {
    expect(openingFor(topic)?.text).toMatch(/\?$/);
  });
});
