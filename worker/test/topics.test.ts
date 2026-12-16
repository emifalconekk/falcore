import { describe, expect, it } from 'vitest';
import { openingFor } from '../src/coach/topics';

describe('openingFor', () => {
  it.each(['hrv', 'fc', 'battery', 'sueno', 'vdot', 'load', 'steps'])('opens a chat about %s with a title and a question', (topic) => {
    const opening = openingFor(topic);
    expect(opening?.title).toBeTruthy();
    expect(opening?.text).toMatch(/\?$/);
  });

  it('no longer asks for a walk to reach a calorie goal', () => {
    expect(openingFor('caminata')).toBeNull();
  });

  it('asks about calories without a goal', () => {
    expect(openingFor('calories')?.text).not.toMatch(/meta|objetivo/);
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

describe('openingFor the Progress sheets', () => {
  it.each(['paceAtHr', 'predictions', 'paces', 'km'])('opens a chat about %s', (topic) => {
    expect(openingFor(topic)?.text).toMatch(/\?$/);
  });
});
