import { describe, expect, it } from 'vitest';
import { runTemplate, weekTemplate } from '../src/templates';

describe('reply templates', () => {
  it('an easy run gets a short text and no charts', () => {
    const t = runTemplate('easy', 'r1');
    expect(t.fixed).toEqual([]);
    expect(t.guide).toMatch(/2 o 3 líneas/);
  });

  it('a long run always brings the similar runs, a test the VDOT trend', () => {
    expect(runTemplate('long', 'r9').fixed).toEqual(['[[block similar r9]]']);
    expect(runTemplate('test', 'r9').fixed).toEqual(['[[block trend vdot month]]']);
  });

  it('a run outside the plan says so, briefly', () => {
    const t = runTemplate(null, 'r2');
    expect(t.fixed).toEqual([]);
    expect(t.guide).toMatch(/fuera del plan/);
  });

  it('the weekly summary always brings the week', () => {
    expect(weekTemplate('2030-03-04').fixed).toEqual(['[[block week 2030-03-04]]']);
  });
});
