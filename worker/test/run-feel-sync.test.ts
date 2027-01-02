import { expect, it } from 'vitest';
import { syncAll } from '../src/sync/run';
import { useDb } from './helpers/db';
import { run, seedActivities } from './helpers/seed';

const ctx = useDb();

it('the sync of everything asks how the runs felt', async () => {
  const today = new Date().toISOString().slice(0, 10);
  await seedActivities(ctx.db, [run('90', today)]);
  const fetcher = (async (_url: string, init?: RequestInit) => {
    const { params } = JSON.parse((init?.body as string) ?? '{}') as { params?: { name: string } };
    const answer = params?.name === 'get_activity' ? { summaryDTO: { directWorkoutFeel: 0, directWorkoutRpe: 100 } } : params?.name === 'get_activities_by_date' ? [] : {};
    return Response.json({ result: { content: [{ text: JSON.stringify(answer) }] } });
  }) as unknown as typeof fetch;
  await syncAll({ DB: ctx.db, TIMEZONE: 'America/Montevideo', GARMIN_URL: 'https://g.test/mcp', GARMIN_KEY: 'k' } as never, fetcher);
  expect(await ctx.db.prepare("SELECT feel, rpe FROM activities WHERE id = '90'").first()).toEqual({ feel: 1, rpe: 10 });
});
