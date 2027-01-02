import type Anthropic from '@anthropic-ai/sdk';
import type { ActivityDetail, ActivityView } from '@panel/core';
import { beforeAll, describe, expect, it } from 'vitest';
import app from '../src/index';
import { createSession } from '../src/auth';
import { analyzeRun } from '../src/coach/automatic';
import { MAIN_MODEL } from '../src/coach/models';
import type { CoachClient } from '../src/coach/reply';
import { runTool } from '../src/coach/tools';
import { syncGarmin } from '../src/sync/garmin';
import type { ToolCaller } from '../src/sync/mcp-client';
import { syncRunFeel } from '../src/sync/run-feel';
import { buildToday } from '../src/views/today';
import { useDb } from './helpers/db';
import { run, seedActivities, seedProfile } from './helpers/seed';

const TODAY = '2030-03-10';
const ctx = useDb();
let cookie = '';

/** Garmin with what was logged for each run; `asked` keeps the runs it was asked for. */
function garmin(logged: Record<string, { feel?: number; rpe?: number } | 'down'>) {
  const asked: string[] = [];
  const call = (async (name: string, { activityId }: { activityId: number }) => {
    expect(name).toBe('get_activity');
    asked.push(String(activityId));
    const run = logged[activityId];
    if (run === 'down') throw new Error('Garmin: HTTP 500');
    return { activityId, summaryDTO: { distance: 6000, directWorkoutFeel: run?.feel, directWorkoutRpe: run?.rpe } };
  }) as unknown as ToolCaller;
  return { call, asked };
}
const stored = (id: string) => ctx.db.prepare('SELECT feel, rpe FROM activities WHERE id = ?').bind(id).first();
const get = async <T,>(path: string) =>
  (await (await app.request(`/api${path}`, { headers: { Cookie: cookie } }, { DB: ctx.db, APP_VERSION: 'dev', TIMEZONE: 'America/Montevideo' })).json()) as T;

beforeAll(async () => {
  await seedProfile(ctx.db);
  cookie = `panel_session=${await createSession(ctx.db)}`;
  await seedActivities(ctx.db, [
    run('1', '2030-02-01'), run('2', '2030-02-03'), run('3', '2030-03-08', { name: 'Umbral' }), run('4', '2030-03-10', { name: 'Suave' }),
    { ...run('5', '2030-03-10', { name: 'Caminata' }), sport: 'walk' },
  ]);
});

describe('the sync reads how each run felt', () => {
  it('asks for every run, newest first, and keeps the face and the effort', async () => {
    const { call, asked } = garmin({ 1: { feel: 100, rpe: 30 }, 3: { feel: 75, rpe: 80 }, 4: { feel: 25, rpe: 40 } });
    expect(await syncRunFeel(ctx.db, call, TODAY)).toBe(4);
    expect(asked).toEqual(['4', '3', '2', '1']);
    expect(await stored('3')).toEqual({ feel: 4, rpe: 8 });
    expect(await stored('4')).toEqual({ feel: 2, rpe: 4 });
    expect(await stored('2')).toEqual({ feel: null, rpe: null });
  });

  it('looks again only during the two days after the run, and takes the correction', async () => {
    const { call, asked } = garmin({ 3: { feel: 50, rpe: 90 }, 4: { feel: 25, rpe: 40 } });
    await syncRunFeel(ctx.db, call, TODAY);
    expect(asked).toEqual(['4', '3']);
    expect(await stored('3')).toEqual({ feel: 3, rpe: 9 });
    const later = garmin({});
    await syncRunFeel(ctx.db, later.call, '2030-03-13');
    expect(later.asked).toEqual([]);
  });

  it('a run Garmin cannot return keeps what it had and does not hold back the others', async () => {
    const { call } = garmin({ 3: { feel: 75, rpe: 80 }, 4: 'down' });
    await expect(syncRunFeel(ctx.db, call, TODAY)).rejects.toThrow('Garmin: HTTP 500');
    expect(await stored('4')).toEqual({ feel: 2, rpe: 4 });
    expect(await stored('3')).toEqual({ feel: 4, rpe: 8 });
  });

  it('an answer without the run is a failure, not a run with nothing logged', async () => {
    const empty = (async () => ({ error: 'busy' })) as unknown as ToolCaller;
    await expect(syncRunFeel(ctx.db, empty, TODAY)).rejects.toThrow('get_activity');
    expect(await stored('3')).toEqual({ feel: 4, rpe: 8 });
  });

  it('bringing the activities again does not erase it', async () => {
    const list = (async (name: string) => (name === 'get_activities_by_date'
      ? [{ activityId: 4, name: 'Suave', type: 'running', startLocal: '2030-03-10 20:00:00', distanceKm: 6, durationMin: 40, avgHR: 140 }] : {})) as unknown as ToolCaller;
    await syncGarmin(ctx.db, list, TODAY, 1);
    expect(await stored('4')).toEqual({ feel: 2, rpe: 4 });
  });

  it('a few runs per sync', async () => {
    await seedActivities(ctx.db, Array.from({ length: 9 }, (_, i) => run(String(20 + i), `2029-01-0${i + 1}`)));
    const { call, asked } = garmin({});
    await syncRunFeel(ctx.db, call, '2030-06-01');
    expect(asked).toHaveLength(5);
  });
});

describe('where it shows', () => {
  it('in the list, in the run and in the last run of Today', async () => {
    const list = await get<ActivityView[]>('/activities');
    expect(list.find((a) => a.id === '3')).toMatchObject({ feel: 4, rpe: 8 });
    expect(list.find((a) => a.id === '2')).toMatchObject({ feel: null, rpe: null });
    expect((await get<ActivityDetail>('/activities/3')).activity).toMatchObject({ feel: 4, rpe: 8 });
    expect((await buildToday(ctx.db, TODAY)).lastRun).toMatchObject({ id: '4', feel: 2, rpe: 4 });
  });
});

describe('the coach', () => {
  it('reads it in words with the other numbers of the run', async () => {
    const { content } = await runTool(ctx.db, 'get_activities', { from: '2030-03-08', to: '2030-03-10' });
    const runs = JSON.parse(content) as Record<string, unknown>[];
    expect(runs.find((r) => r.id === '3')).toMatchObject({ feel: 'Buena', rpe: 8 });
    expect(runs.find((r) => r.id === '5')).not.toHaveProperty('feel');
    for (const r of runs) expect(r).not.toHaveProperty('feel_read');
  });

  const asks = async (id: string) => {
    const calls: Anthropic.Beta.Messages.MessageCreateParamsNonStreaming[] = [];
    const client: CoachClient = {
      create: async (p) => {
        calls.push(structuredClone(p));
        return { id: 'm', type: 'message', role: 'assistant', model: MAIN_MODEL, content: [{ type: 'text', text: 'Bien.' }], stop_reason: 'end_turn', usage: { input_tokens: 1, output_tokens: 1, cache_read_input_tokens: 0, cache_creation_input_tokens: 0 } } as unknown as Anthropic.Beta.Messages.BetaMessage;
      },
    };
    await analyzeRun(ctx.db, client, id, TODAY);
    return JSON.stringify(calls[0]!.messages);
  };

  it('is told about it when it analyzes the run', async () => {
    const message = await asks('3');
    expect(message).toContain('esfuerzo 8 de 10');
    expect(message).toContain('sensación Buena');
  });

  it('is told nothing when nothing was logged', async () => {
    expect(await asks('2')).not.toMatch(/esfuerzo|sensación/);
  });
});
