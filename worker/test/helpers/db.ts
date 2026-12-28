import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterAll, beforeAll } from 'vitest';
import { getPlatformProxy } from 'wrangler';

const WORKER_DIR = join(import.meta.dirname, '../..');
const MIGRATIONS = join(WORKER_DIR, 'migrations');

/** A fresh, migrated local D1 (workerd via Wrangler), not persisted between runs. */
export async function freshDb(): Promise<{ db: D1Database; dispose: () => Promise<void> }> {
  const proxy = await getPlatformProxy<{ DB: D1Database }>({ configPath: join(WORKER_DIR, 'wrangler.jsonc'), persist: false });
  const db = proxy.env.DB;
  for (const file of readdirSync(MIGRATIONS).sort()) {
    const statements = readFileSync(join(MIGRATIONS, file), 'utf8')
      .replace(/^--.*$/gm, '')
      .split(';')
      .map((s) => s.trim())
      .filter(Boolean);
    await db.batch(statements.map((s) => db.prepare(s)));
  }
  return { db, dispose: proxy.dispose };
}

/** One fresh database for the tests around the call. Ready in every hook and test that comes after it. */
export function useDb(): { db: D1Database } {
  const ctx = {} as Awaited<ReturnType<typeof freshDb>>;
  beforeAll(async () => { Object.assign(ctx, await freshDb()); });
  afterAll(async () => { await ctx.dispose(); });
  return ctx;
}
