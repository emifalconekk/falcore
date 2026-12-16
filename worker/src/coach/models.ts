// Model choice by monthly spend, and what each call costs (USD per million tokens).
import type { CoachStatus } from '@panel/core';

export const MAIN_MODEL = 'claude-sonnet-5-5';
export const CHEAP_MODEL = 'claude-haiku-5-5';
export const SWITCH_TO_CHEAP_USD = 4;
export const MONTHLY_CAP_USD = 5;

const PRICES: Record<string, { input: number; output: number; cacheRead: number; cacheWrite: number }> = {
  [MAIN_MODEL]: { input: 2, output: 10, cacheRead: 0.1, cacheWrite: 2.5 },
  [CHEAP_MODEL]: { input: 0.1, output: 0.5, cacheRead: 0.01, cacheWrite: 0.125 },
};

export type Usage = { input_tokens: number; output_tokens: number; cache_read_input_tokens?: number | null; cache_creation_input_tokens?: number | null };

export function costUsd(model: string, usage: Usage): number {
  const p = PRICES[model] ?? PRICES[MAIN_MODEL]!;
  return (
    (usage.input_tokens * p.input +
      usage.output_tokens * p.output +
      (usage.cache_read_input_tokens ?? 0) * p.cacheRead +
      (usage.cache_creation_input_tokens ?? 0) * p.cacheWrite) /
    1_000_000
  );
}

/** null when the month's cap is reached. */
export function modelFor(spentUsd: number): string | null {
  if (spentUsd >= MONTHLY_CAP_USD) return null;
  return spentUsd >= SWITCH_TO_CHEAP_USD ? CHEAP_MODEL : MAIN_MODEL;
}

export async function spentThisMonth(db: D1Database, now = new Date()): Promise<number> {
  const row = await db.prepare('SELECT COALESCE(SUM(usd), 0) AS usd FROM ai_costs WHERE at LIKE ?').bind(`${now.toISOString().slice(0, 7)}%`).first<{ usd: number }>();
  return row?.usd ?? 0;
}

/** For the chat's banners: whether the coach answers, with the cheap model, or not until next month. */
export async function coachStatus(db: D1Database, connected: boolean, now = new Date()): Promise<CoachStatus> {
  if (!connected) return { state: 'offline', resetsOn: null };
  const spent = await spentThisMonth(db, now);
  if (spent < SWITCH_TO_CHEAP_USD) return { state: 'ok', resetsOn: null };
  const resetsOn = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 1)).toISOString().slice(0, 10);
  return { state: spent >= MONTHLY_CAP_USD ? 'capped' : 'cheap', resetsOn };
}

/** `threadId` is the chat the call belongs to, so the spend detail can show the chats that cost the most. */
export async function logCost(db: D1Database, model: string, purpose: string, usage: Usage, threadId: string | null = null): Promise<void> {
  await db
    .prepare('INSERT INTO ai_costs (at, model, purpose, input_tokens, output_tokens, cache_read_tokens, cache_write_tokens, usd, thread_id) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)')
    .bind(new Date().toISOString(), model, purpose, usage.input_tokens, usage.output_tokens, usage.cache_read_input_tokens ?? 0, usage.cache_creation_input_tokens ?? 0, costUsd(model, usage), threadId)
    .run();
}
