// Daily copy into KV of every table but keys, sessions and logs, kept 30 days. D1 Time Travel covers the finer-grained restores.
const TABLES = ['days', 'activities', 'run_tracks', 'gym_sessions', 'weights', 'plan_sessions', 'goals', 'sleep_goals', 'memory', 'threads', 'messages', 'ai_costs', 'settings', 'push_subscriptions'];
const KEEP_SECONDS = 30 * 86_400;

export async function dailyBackup(db: D1Database, kv: KVNamespace, today: string): Promise<boolean> {
  const key = `backup:${today}`;
  if (await kv.get(key, 'stream').then((s) => s !== null)) return false;
  const results = await db.batch(TABLES.map((t) => db.prepare(`SELECT * FROM ${t}`)));
  const dump = Object.fromEntries(TABLES.map((t, i) => [t, results[i]!.results]));
  await kv.put(key, JSON.stringify({ at: new Date().toISOString(), tables: dump }), { expirationTtl: KEEP_SECONDS });
  return true;
}
