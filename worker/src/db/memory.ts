import { memoryFromMarkdown } from '@panel/core';
import { readSetting } from './profile';

/**
 * The hand-written context (seeded as `coachContext`) becomes memory lines, so the coach and
 * the Settings screen read the same table. Runs before each read; a context loaded again adds
 * only the lines that are not there yet.
 */
export async function absorbCoachContext(db: D1Database): Promise<void> {
  const markdown = await readSetting<string>(db, 'coachContext');
  if (markdown === null) return;
  const now = new Date().toISOString();
  await db.batch([
    ...memoryFromMarkdown(markdown).map((line) =>
      db
        .prepare("INSERT INTO memory (category, text, source, created_at, updated_at) SELECT ?, ?, 'emilio', ?, ? WHERE NOT EXISTS (SELECT 1 FROM memory WHERE text = ?)")
        .bind(line.category, line.text, now, now, line.text),
    ),
    db.prepare("DELETE FROM settings WHERE key = 'coachContext'"),
  ]);
}
