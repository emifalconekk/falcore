// A coach action runs only when Emilio taps it; its state stays with the message.
import type { ActionState, ChatAction, ChatPart } from '@panel/core';
import type { Env } from '../env';
import { localDate } from '../dates';
import { moveCheckFor, moveSession } from '../db/plan-moves';
import { readProfile } from '../db/profile';
import type { MessageRow, PlanRow } from '../db/rows';
import { mcpCaller } from '../sync/mcp-client';
import { writeGymNote } from '../sync/opengym';
import { replaceOnWatch } from '../sync/watch';
import type { Stored } from './thread';

async function carryOut(env: Env, action: ChatAction): Promise<boolean> {
  if (action.type === 'gymnote') {
    if (!env.OPENGYM_URL || !env.OPENGYM_TOKEN) return false;
    await writeGymNote(env.OPENGYM_URL, env.OPENGYM_TOKEN, action.exerciseId, action.text, localDate(env.TIMEZONE));
    return true;
  }
  const run = await env.DB.prepare('SELECT * FROM plan_sessions WHERE id = ?').bind(action.sessionId).first<PlanRow>();
  if (!run) return false;
  if (action.type === 'move') {
    if (!(await moveCheckFor(env.DB, run, action.to, localDate(env.TIMEZONE))).ok) return false;
    await moveSession(env.DB, run, action.to);
    return true;
  }
  if (!env.GARMIN_URL || !env.GARMIN_KEY) return false;
  await replaceOnWatch(env.DB, mcpCaller(env.GARMIN_URL, env.GARMIN_KEY), run, await readProfile(env.DB), action.surface);
  return true;
}

/** Applies or dismisses the action at `index` of a message's parts. Null when there is no pending one there. */
export async function decideAction(env: Env, message: MessageRow, index: number, decision: 'apply' | 'dismiss'): Promise<ActionState | null> {
  const stored = JSON.parse(message.content) as Stored;
  const part = stored.view?.[index];
  if (part?.kind !== 'action' || part.action.state === 'done' || part.action.state === 'dismissed') return null;
  const state: ActionState = decision === 'dismiss' ? 'dismissed' : (await carryOut(env, part.action).catch(() => false)) ? 'done' : 'failed';
  const view = stored.view!.map((p, i): ChatPart => (i === index ? { kind: 'action', action: { ...part.action, state } } : p));
  await env.DB.prepare('UPDATE messages SET content = ? WHERE id = ?').bind(JSON.stringify({ ...stored, view }), message.id).run();
  return state;
}
