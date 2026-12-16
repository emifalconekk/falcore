// The month's AI spend in detail, read from what every AI call recorded.
import { addDays, type AiSpendView } from '@panel/core';
import { MONTHLY_CAP_USD, SWITCH_TO_CHEAP_USD } from '../coach/models';

const TOP_CHATS = 5;
// Chats are the talks and their titles; everything else is an automatic analysis.
const CHAT_PURPOSES = new Set(['chat', 'title']);

const cents = (usd: number) => Math.round(usd * 100) / 100;

export async function buildAiSpend(db: D1Database, today: string): Promise<AiSpendView> {
  const month = today.slice(0, 7);
  const [rows, top] = await Promise.all([
    db.prepare('SELECT substr(at, 1, 10) AS date, purpose, SUM(usd) AS usd FROM ai_costs WHERE at LIKE ? GROUP BY date, purpose').bind(`${month}%`).all<{ date: string; purpose: string; usd: number }>(),
    db.prepare(`SELECT c.thread_id AS threadId, t.title AS title, SUM(c.usd) AS usd FROM ai_costs c JOIN threads t ON t.id = c.thread_id
      WHERE c.at LIKE ? GROUP BY c.thread_id ORDER BY usd DESC LIMIT ?`).bind(`${month}%`, TOP_CHATS).all<{ threadId: string; title: string; usd: number }>(),
  ]);
  const spent = rows.results.reduce((sum, r) => sum + r.usd, 0);
  const dayOfMonth = Number(today.slice(8));
  const daysInMonth = new Date(Date.UTC(Number(today.slice(0, 4)), Number(today.slice(5, 7)), 0)).getUTCDate();
  const byDay: AiSpendView['byDay'] = [];
  for (let d = `${month}-01`; d <= today; d = addDays(d, 1)) {
    byDay.push({ date: d, usd: cents(rows.results.filter((r) => r.date === d).reduce((sum, r) => sum + r.usd, 0)) });
  }
  const chats = rows.results.filter((r) => CHAT_PURPOSES.has(r.purpose)).reduce((sum, r) => sum + r.usd, 0);
  return {
    spentUsd: spent,
    capUsd: MONTHLY_CAP_USD,
    cheapFromUsd: SWITCH_TO_CHEAP_USD,
    projectedUsd: (spent / dayOfMonth) * daysInMonth,
    byDay,
    byKind: { chats, analyses: spent - chats },
    topChats: top.results.map((t) => ({ ...t, usd: cents(t.usd) })),
  };
}
