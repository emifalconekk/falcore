// Threads keep every content block the API returned, so later turns resend them unchanged.
import type Anthropic from '@anthropic-ai/sdk';
import type { ChatPart } from '@panel/core';
import type { MessageRow, ThreadRow } from '../db/rows';
import { CHEAP_MODEL, logCost } from './models';
import type { CoachClient } from './reply';

type Block = Anthropic.Beta.Messages.BetaContentBlockParam;
/**
 * `view` is how the chat shows a coach reply: its text with the panel blocks and actions built in.
 * `askedAt` is the local date and time the coach got a question, like "2030-03-06 16:34".
 */
export type Stored = { blocks: Block[]; hidden?: boolean; view?: ChatPart[]; askedAt?: string };

/** A free chat keeps this title until the first answer names it. */
export const NEW_CHAT_TITLE = 'Charla nueva';
const TITLE_MAX = 60;

export async function createThread(db: D1Database, kind: ThreadRow['kind'], title: string, ref: string | null = null): Promise<string> {
  const id = crypto.randomUUID();
  const now = new Date().toISOString();
  await db.prepare('INSERT INTO threads (id, kind, title, ref, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?)').bind(id, kind, title, ref, now, now).run();
  return id;
}

type NewMessage = { role: MessageRow['role']; stored: Stored };

/** All of them or none. */
export async function addMessages(db: D1Database, threadId: string, messages: NewMessage[]): Promise<void> {
  const now = new Date().toISOString();
  await db.batch([
    ...messages.map((m) => db.prepare('INSERT INTO messages (thread_id, role, content, created_at) VALUES (?, ?, ?, ?)').bind(threadId, m.role, JSON.stringify(m.stored), now)),
    db.prepare('UPDATE threads SET updated_at = ? WHERE id = ?').bind(now, threadId),
  ]);
}

export const addMessage = (db: D1Database, threadId: string, role: MessageRow['role'], stored: Stored): Promise<void> => addMessages(db, threadId, [{ role, stored }]);

export async function readMessages(db: D1Database, threadId: string): Promise<(MessageRow & { stored: Stored })[]> {
  const { results } = await db.prepare('SELECT * FROM messages WHERE thread_id = ? ORDER BY id').bind(threadId).all<MessageRow>();
  return results.map((m) => ({ ...m, stored: JSON.parse(m.content) as Stored }));
}

/** The chat with its last question dated. Kept with the question: dating it again later would change what the API has cached. */
export async function readDated(db: D1Database, threadId: string, now: string): Promise<(MessageRow & { stored: Stored })[]> {
  const messages = await readMessages(db, threadId);
  const last = messages.at(-1);
  if (last?.role === 'user' && !last.stored.askedAt) {
    last.stored.askedAt = now;
    await db.prepare('UPDATE messages SET content = ? WHERE id = ?').bind(JSON.stringify(last.stored), last.id).run();
  }
  return messages;
}

/** Names a new chat after its first exchange, with the cheap model. Later calls leave the title alone. */
export async function nameThread(db: D1Database, client: CoachClient, threadId: string): Promise<void> {
  const thread = await db.prepare('SELECT title FROM threads WHERE id = ?').bind(threadId).first<{ title: string }>();
  if (thread?.title !== NEW_CHAT_TITLE) return;
  const talk = (await readMessages(db, threadId))
    .filter((m) => !m.stored.hidden)
    .map((m) => `${m.role === 'user' ? 'Atleta' : 'Coach'}: ${textOf(m.stored.blocks)}`)
    .join('\n')
    .slice(0, 2000);
  const response = await client.create({
    model: CHEAP_MODEL,
    max_tokens: 30,
    // Haiku thinks by default, and its thinking would use up these tokens before the title.
    thinking: { type: 'disabled' },
    messages: [{ role: 'user', content: `Escribí un título de 3 a 6 palabras, en español, que diga de qué trata esta charla. Solo el título.\n\n${talk}` }],
  });
  await logCost(db, response.model ?? CHEAP_MODEL, 'title', response.usage, threadId);
  const title = textOf(response.content as Block[]).replace(/^["'«]+|["'».]+$/g, '').trim().slice(0, TITLE_MAX);
  if (title) await db.prepare('UPDATE threads SET title = ? WHERE id = ?').bind(title, threadId).run();
}

export function textOf(blocks: Block[]): string {
  return blocks
    .filter((b): b is Anthropic.Beta.Messages.BetaTextBlockParam => b.type === 'text')
    .map((b) => b.text)
    .join('\n\n')
    .trim();
}
