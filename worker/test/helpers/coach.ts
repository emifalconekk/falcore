import type Anthropic from '@anthropic-ai/sdk';
import type { CoachClient } from '../../src/coach/reply';

type Params = Anthropic.Beta.Messages.MessageCreateParamsNonStreaming;

/** A coach that gives these replies in order, and keeps what it was asked. */
export function scripted(...replies: (Anthropic.Beta.Messages.BetaMessage | Error)[]): CoachClient & { calls: Params[] } {
  const calls: Params[] = [];
  return {
    calls,
    create: async (params) => {
      calls.push(structuredClone(params));
      const reply = replies.shift()!;
      if (reply instanceof Error) throw reply;
      return reply;
    },
  };
}
