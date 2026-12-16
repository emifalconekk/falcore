import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import app from '../src/index';
import { createSession } from '../src/auth';
import { contextBlock } from '../src/coach/prompt';
import { readSetting, writeSetting } from '../src/db/profile';
import { freshDb } from './helpers/db';
import { seedProfile } from './helpers/seed';

let ctx: Awaited<ReturnType<typeof freshDb>>;
let env: Record<string, unknown>;
let cookie = '';

const call = (path: string, init: RequestInit = {}) =>
  app.request(`/api${path}`, { ...init, headers: { 'Content-Type': 'application/json', Cookie: cookie, ...(init.headers ?? {}) } }, env);

const CONTEXT = `# Ana
## Objetivo
- 10K sub-50 en octubre.
## Comunicación
- Directo, sin elogios.
`;

beforeAll(async () => {
  ctx = await freshDb();
  env = { DB: ctx.db, APP_VERSION: 'dev', TIMEZONE: 'America/Montevideo' };
  await seedProfile(ctx.db);
  await writeSetting(ctx.db, 'coachContext', CONTEXT);
  cookie = `panel_session=${await createSession(ctx.db)}`;
});
afterAll(async () => { await ctx.dispose(); });

type Item = { id: number; category: string; text: string; source: string };

describe('what the coach knows about you', () => {
  it('shows the hand-written context as memory lines, once', async () => {
    const items = (await (await call('/memory')).json()) as Item[];
    expect(items.map((i) => [i.category, i.text, i.source])).toEqual([
      ['Comunicación', 'Directo, sin elogios.', 'emilio'],
      ['Objetivo', '10K sub-50 en octubre.', 'emilio'],
    ]);
    expect(await readSetting(ctx.db, 'coachContext')).toBeNull();
    expect(((await (await call('/memory')).json()) as Item[])).toHaveLength(2);
  });

  it('gives the coach exactly the memory lines, so editing one changes what it knows', async () => {
    const [first] = (await (await call('/memory')).json()) as Item[];
    await call(`/memory/${first!.id}`, { method: 'PUT', body: JSON.stringify({ text: 'Directo y breve.' }) });
    const block = await contextBlock(ctx.db, '2030-03-06');
    expect(block).toContain('Directo y breve.');
    expect(block).not.toContain('sin elogios');
    expect(block).not.toContain('About the athlete');
  });

  it('absorbs a context loaded again without repeating lines', async () => {
    await writeSetting(ctx.db, 'coachContext', CONTEXT);
    const block = await contextBlock(ctx.db, '2030-03-06');
    expect(block.match(/10K sub-50/g)).toHaveLength(1);
  });
});
