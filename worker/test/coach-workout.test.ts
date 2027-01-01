import type Anthropic from '@anthropic-ai/sdk';
import type { ChatAction, ChatPart, RunStep } from '@panel/core';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import app from '../src/index';
import { createSession } from '../src/auth';
import { MAIN_MODEL } from '../src/coach/models';
import { COACH_PROMPT, contextBlock } from '../src/coach/prompt';
import { coachReply } from '../src/coach/reply';
import { addMessage, createThread, readMessages } from '../src/coach/thread';
import { TOOLS } from '../src/coach/tools';
import { localDate } from '../src/dates';
import type { PlanRow } from '../src/db/rows';
import { reconcilePlan } from '../src/sync/plan-status';
import { buildToday } from '../src/views/today';
import { cardForCoach } from '../src/coach/blocks';
import { addDays, mondayOf } from '@panel/core';
import { useDb } from './helpers/db';
import { scripted } from './helpers/coach';
import { day, hardLaps, run, seedActivities, seedDays, seedPlan, seedProfile } from './helpers/seed';

type Message = Anthropic.Beta.Messages.BetaMessage;
type WorkoutAction = Extract<ChatAction, { type: 'workout' }>;

const ZONE = 'America/Montevideo';
const TODAY = localDate(ZONE);
const usage = { input_tokens: 10, output_tokens: 10, cache_read_input_tokens: 0, cache_creation_input_tokens: 0 };
const answer = (content: unknown[], stop_reason: string): Message => ({ id: 'm', type: 'message', role: 'assistant', model: MAIN_MODEL, content, stop_reason, usage }) as unknown as Message;
const EASY: RunStep[] = [{ kind: 'run', minutes: 30, hr: [125, 145] }];
const input = (values: object = {}) => ({ date: TODAY, kind: 'easy', title: "Suave 30'", surface: 'street', steps: EASY, ...values });

const ctx = useDb();
let env: Record<string, unknown>;
let cookie = '';
beforeAll(async () => {
  env = { DB: ctx.db, APP_VERSION: 'dev', TIMEZONE: ZONE, GARMIN_URL: 'https://garmin.test/mcp', GARMIN_KEY: 'k' };
  await seedProfile(ctx.db);
  cookie = `panel_session=${await createSession(ctx.db)}`;
});

let garmin: { name: string; args: Record<string, unknown> }[] = [];
let garminDown = false;
beforeEach(async () => {
  garmin = [];
  garminDown = false;
  await ctx.db.batch([ctx.db.prepare('DELETE FROM plan_sessions'), ctx.db.prepare('DELETE FROM activities')]);
  vi.stubGlobal('fetch', async (_url: string, init: RequestInit) => {
    const { params } = JSON.parse(String(init.body)) as { params: { name: string; arguments: Record<string, unknown> } };
    if (garminDown) return new Response('', { status: 500 });
    garmin.push({ name: params.name, args: params.arguments });
    return Response.json({ result: { content: [{ text: JSON.stringify(params.name === 'create_workout' ? { workoutId: garmin.length } : {}) }] } });
  });
});
afterEach(() => { vi.unstubAllGlobals(); });

/** One coach turn that calls propose_workout with each input; what the tool said, and the reply as the chat shows it. */
async function propose(...inputs: object[]) {
  const thread = await createThread(ctx.db, 'own', 'Charla');
  await addMessage(ctx.db, thread, 'user', { blocks: [{ type: 'text', text: 'armame una corrida' }] });
  const client = scripted(
    ...inputs.map((i, n) => answer([{ type: 'tool_use', id: `t${n}`, name: 'propose_workout', input: i }], 'tool_use')),
    answer([{ type: 'text', text: 'Va una suave.' }], 'end_turn'),
  );
  await coachReply(ctx.db, client, thread, TODAY, 'chat');
  const reply = (await readMessages(ctx.db, thread)).at(-1)!;
  const view = reply.stored.view ?? [];
  const result = (client.calls.at(-1)!.messages.at(-1)!.content as Anthropic.Beta.Messages.BetaToolResultBlockParam[])[0]!;
  const actions = view.filter((p): p is ChatPart & { kind: 'action'; action: WorkoutAction } => p.kind === 'action').map((p) => p.action);
  const tap = async (index = 1) => {
    const response = await app.request(`/api/threads/${thread}/messages/${reply.id}/actions/${index}`, { method: 'POST', body: JSON.stringify({ decision: 'apply' }), headers: { 'Content-Type': 'application/json', Cookie: cookie } }, env);
    return ((await response.json()) as { state: string }).state;
  };
  return { result: String(result.content), isError: result.is_error, actions, tap };
}

const rows = async () => (await ctx.db.prepare('SELECT * FROM plan_sessions ORDER BY date').all<PlanRow>()).results;

describe('a run the coach puts together', () => {
  it('becomes a card with every step, and nothing is stored until it is tapped', async () => {
    const { actions, isError } = await propose(input({ kind: 'quality', title: 'Umbral corto', steps: [{ kind: 'run', minutes: 10, hr: [165, 175] }] }));
    expect(isError).toBe(false);
    expect(actions).toHaveLength(1);
    expect(actions[0]).toMatchObject({ type: 'workout', title: 'Umbral corto', state: 'pending', workout: { date: TODAY, surface: 'street' } });
    expect(actions[0]!.steps.map((s) => s.kind !== 'repeat' && s.minutes)).toEqual([12, 10]); // the street warm-up, then the session
    expect(await rows()).toEqual([]);
    expect(garmin).toEqual([]);
  });

  it('has one warm-up even when the coach writes its own, on the card and on the watch', async () => {
    const reps = { kind: 'repeat', times: 2, steps: [{ kind: 'run', minutes: 9, hr: [165, 175] }, { kind: 'recover', minutes: 3 }] };
    const { actions, tap } = await propose(input({ kind: 'quality', title: "Tempo 2×9'", steps: [{ kind: 'run', minutes: 10, hr: [120, 140], note: 'suave' }, reps] }));
    expect(actions[0]!.steps.map((s) => s.kind)).toEqual(['run', 'repeat']);
    await tap();
    expect((garmin[0]!.args.steps as { type: string }[]).map((s) => s.type)).toEqual(['warmup', 'repeat']);
  });

  it('asks the coach to end with the reps when their last recovery already closes the session', async () => {
    const reps = { kind: 'repeat', times: 2, steps: [{ kind: 'run', minutes: 9, hr: [165, 175] }, { kind: 'recover', minutes: 3 }] };
    const easyEnd = { kind: 'run', minutes: 8, hr: [125, 145] };
    const { result, isError, actions } = await propose(input({ kind: 'quality', steps: [reps, easyEnd] }));
    expect({ isError, actions }).toEqual({ isError: true, actions: [] });
    expect(result).toContain('last recovery');
    expect((await propose(input({ kind: 'quality', steps: [reps] }))).isError).toBe(false);
    expect((await propose(input({ kind: 'quality', steps: [{ kind: 'run', minutes: 20, hr: [165, 175] }, easyEnd] }))).isError).toBe(false);
  });

  it('tapping it puts an extra on the calendar and sends it to the watch', async () => {
    const { tap } = await propose(input());
    expect(await tap()).toBe('done');
    expect(await rows()).toMatchObject([{ date: TODAY, kind: 'easy', title: "Suave 30'", status: 'planned', extra: 1, watch_workout_id: 1 }]);
    expect(garmin.map((c) => c.name)).toEqual(['create_workout', 'schedule_workout']);
    expect(garmin[1]!.args).toEqual({ workoutId: 1, date: TODAY });
    expect((await buildToday(ctx.db, TODAY)).run).toMatchObject({ title: "Suave 30'", extra: true });
  });

  it('when Garmin fails, trying again does not leave two sessions', async () => {
    const { tap } = await propose(input());
    garminDown = true;
    expect(await tap()).toBe('failed');
    garminDown = false;
    expect(await tap()).toBe('done');
    expect(await rows()).toHaveLength(1);
  });

  it('a new version of an accepted extra replaces it, on the watch too', async () => {
    await (await propose(input())).tap();
    const longer = await propose(input({ title: "Suave 40'" }));
    expect(await longer.tap()).toBe('done');
    expect(await rows()).toMatchObject([{ title: "Suave 40'", extra: 1 }]);
    expect(garmin.map((c) => c.name)).toEqual(['create_workout', 'schedule_workout', 'delete_workout', 'create_workout', 'schedule_workout']);
  });

  it('two versions in the same reply leave only the last card', async () => {
    const { actions } = await propose(input(), input({ title: "Suave 20'" }));
    expect(actions.map((a) => a.title)).toEqual(["Suave 20'"]);
  });

  it('never lands on a day of the plan, on a day already run or in the past', async () => {
    await seedPlan(ctx.db, [{ id: 'p', date: TODAY, kind: 'long', title: 'Larga', main: EASY }]);
    const onPlan = await propose(input());
    expect(onPlan).toMatchObject({ isError: true, actions: [] });
    expect(onPlan.result).toContain('Larga');
    await ctx.db.prepare('DELETE FROM plan_sessions').run();
    await seedActivities(ctx.db, [run('r1', TODAY)]);
    expect(await propose(input())).toMatchObject({ isError: true, actions: [] });
    expect(await propose(input({ date: addDays(TODAY, -1) }))).toMatchObject({ isError: true, actions: [] });
    expect(await propose(input({ date: addDays(TODAY, 30) }))).toMatchObject({ isError: true, actions: [] });
  });

  it('a card tapped after the day was taken does nothing', async () => {
    const { tap } = await propose(input());
    await seedPlan(ctx.db, [{ id: 'p', date: TODAY, kind: 'easy', title: 'Suave', main: EASY }]);
    expect(await tap()).toBe('failed');
    expect(await rows()).toHaveLength(1);
    expect(garmin).toEqual([]);
  });

  it('warns the coach when a hard one lands next to another hard one, and leaves the choice to the athlete', async () => {
    await seedPlan(ctx.db, [{ id: 'p', date: addDays(TODAY, 1), kind: 'quality', title: 'Umbral', main: EASY }]);
    const { result, actions } = await propose(input({ kind: 'quality' }));
    expect(result).toContain('exigente');
    expect(actions).toHaveLength(1);
    expect((await propose(input())).result).not.toContain('warning');
  });

  it('tells the coach what is wrong with steps that do not add up', async () => {
    const { result, isError } = await propose(input({ steps: [{ kind: 'run', minutes: 30 }] }));
    expect(isError).toBe(true);
    expect(result).toContain('hr or pace');
  });
});

describe('an extra and the plan', () => {
  it('does not count towards the plan, in Today nor in the week card', async () => {
    const monday = mondayOf(TODAY);
    const other = addDays(monday, TODAY === monday ? 1 : 0);
    await seedPlan(ctx.db, [{ id: 'p', date: other, kind: 'easy', title: 'Suave', main: EASY }]);
    await (await propose(input())).tap();
    const { week } = await buildToday(ctx.db, TODAY);
    expect(week.filter((d) => d.status !== null).map((d) => d.date)).toEqual([other]);
    const card = await cardForCoach(ctx.db, `week ${monday}`, TODAY);
    expect(card.part).toMatchObject({ block: { runs: { done: 0, planned: 1 } } });
  });

  it('is linked to its run when it is run, and goes away when it is not', async () => {
    await ctx.db.batch(['2030-03-04', '2030-03-05'].map((date) =>
      ctx.db.prepare("INSERT INTO plan_sessions (id, date, kind, title, detail, extra) VALUES (?, ?, 'easy', 'Suave', '[]', 1)").bind(`x${date}`, date)));
    await seedActivities(ctx.db, [run('r5', '2030-03-05')]);
    await reconcilePlan(ctx.db, '2030-03-06');
    // Garmin has not sent anything after the 4th yet: that run may still arrive.
    expect(await rows()).toHaveLength(2);
    await seedDays(ctx.db, [day('2030-03-05')]);
    await reconcilePlan(ctx.db, '2030-03-06');
    expect(await rows()).toMatchObject([{ date: '2030-03-05', status: 'done', activity_id: 'r5' }]);
  });
});

describe('what it costs to teach the coach', () => {
  it('gives it the paces of the current VDOT, so it never makes one up', async () => {
    await seedActivities(ctx.db, [run('r1', addDays(TODAY, -3), { laps: hardLaps(42) })]);
    expect(await contextBlock(ctx.db, TODAY)).toMatch(/easy \d:\d\d-\d:\d\d, threshold \d:\d\d, interval \d:\d\d/);
  });

  it('takes few tokens: the tool and its rules stay under 2,600 characters', () => {
    const rules = COACH_PROMPT.split('\n').filter((line) => line.includes('propose_workout')).join('\n');
    expect(rules).not.toBe('');
    expect(JSON.stringify(TOOLS.find((t) => t.name === 'propose_workout')).length + rules.length).toBeLessThan(2600);
  });
});
