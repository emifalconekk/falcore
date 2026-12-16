import { describe, expect, it } from 'vitest';
import { splitMarkers } from '../src/chat';

describe('splitMarkers', () => {
  it('splits a reply into text and the blocks and actions the coach asked for, in order', () => {
    const reply = 'Vas bien.\n[[block trend vdot]]\nLo que más empujó:\n- Las series.\n[[action watch s12 treadmill]]';
    expect(splitMarkers(reply)).toEqual([
      { kind: 'text', text: 'Vas bien.' },
      { kind: 'marker', marker: { what: 'block', name: 'trend', args: ['vdot'] } },
      { kind: 'text', text: 'Lo que más empujó:\n- Las series.' },
      { kind: 'marker', marker: { what: 'action', name: 'watch', args: ['s12', 'treadmill'] } },
    ]);
  });

  it('leaves a reply without markers as one text', () => {
    expect(splitMarkers('Hola.\n\nTodo bien.')).toEqual([{ kind: 'text', text: 'Hola.\n\nTodo bien.' }]);
  });

  it('ignores brackets inside a sentence', () => {
    expect(splitMarkers('Mirá [[block trend vdot]] acá.')).toEqual([{ kind: 'text', text: 'Mirá [[block trend vdot]] acá.' }]);
  });
});
