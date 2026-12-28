import { expect, it } from 'vitest';
import { useDb } from './helpers/db';

const ctx = useDb();

it('applies the migrations', async () => {
  const { results } = await ctx.db.prepare("SELECT name FROM sqlite_master WHERE type = 'table' ORDER BY name").all<{ name: string }>();
  expect(results.map((r) => r.name)).toEqual(expect.arrayContaining(['activities', 'days', 'goals', 'memory', 'messages', 'plan_sessions', 'threads']));
});
