// Messages the coach writes on its own: one per new run, and the Sunday summary.
import { addDays, FEEL_NAMES, mondayOf, runTemplate, weekTemplate, type ReplyTemplate } from '@panel/core';
import { threadIdFor } from '../db/queries';
import type { ActivityRow, PlanRow } from '../db/rows';
import { coachReply, type CoachClient } from './reply';
import { runDetailFacts } from '../db/run-detail';
import { addMessage, createThread, readMessages } from './thread';

async function kickoff(db: D1Database, client: CoachClient, threadId: string, prompt: string, template: ReplyTemplate, today: string, purpose: string): Promise<void> {
  const text = `${prompt}\n\nForma de la respuesta: ${template.guide}`;
  await addMessage(db, threadId, 'user', { blocks: [{ type: 'text', text }], hidden: true });
  await coachReply(db, client, threadId, today, purpose, template.fixed);
  await db.prepare('UPDATE threads SET unread = 1 WHERE id = ?').bind(threadId).run();
}

const hasReply = async (db: D1Database, threadId: string) =>
  (await readMessages(db, threadId)).some((m) => m.role === 'assistant' && !m.stored.hidden);

/** Every run has one chat; whichever button is tapped first creates it. Null when the run does not exist. */
export async function runThread(db: D1Database, activityId: string): Promise<string | null> {
  const run = await db.prepare('SELECT name FROM activities WHERE id = ?').bind(activityId).first<Pick<ActivityRow, 'name'>>();
  if (!run) return null;
  return (await threadIdFor(db, 'workout', activityId)) ?? (await createThread(db, 'workout', run.name, activityId));
}

/** What the athlete logged on the watch, and what to do with it; empty when nothing was logged. */
function feltLine({ feel, rpe }: Pick<ActivityRow, 'feel' | 'rpe'>): string {
  const logged = [rpe && `esfuerzo ${rpe} de 10`, feel && `sensación ${FEEL_NAMES[feel - 1]}`].filter(Boolean);
  if (!logged.length) return '';
  return ` El atleta cargó en el reloj: ${logged.join(' y ')}. Decí si eso va con el pulso, el ritmo y lo que pedía el plan.`;
}

/** Writes the analysis in the run's chat, once. `note` is what Emilio added (e.g. the treadmill speed). Null if already analyzed. */
export async function analyzeRun(db: D1Database, client: CoachClient, activityId: string, today: string, note?: string): Promise<string | null> {
  const run = await db.prepare('SELECT * FROM activities WHERE id = ?').bind(activityId).first<ActivityRow>();
  if (!run || run.analyzed_at) return null;
  const threadId = (await runThread(db, activityId))!;
  const clarified = note?.trim() ? ` Aclaración del atleta: "${note.trim()}".` : '';
  const prompt = `Analizá la corrida ${activityId} del ${run.date} ("${run.name}").${clarified}${feltLine(run)} Mirá el plan de esa semana y corridas parecidas de las últimas semanas antes de opinar.`;
  const session = await db.prepare('SELECT kind FROM plan_sessions WHERE activity_id = ?').bind(activityId).first<Pick<PlanRow, 'kind'>>();
  await kickoff(db, client, threadId, prompt, runTemplate(session?.kind ?? null, activityId, await runDetailFacts(db, activityId)), today, 'run_analysis');
  await db.prepare('UPDATE activities SET analyzed_at = ? WHERE id = ?').bind(new Date().toISOString(), activityId).run();
  return threadId;
}

/** The summary of the week `date` is in, once; a week whose summary failed is tried again. Null if already written. */
export async function weeklySummary(db: D1Database, client: CoachClient, date: string, today = date): Promise<string | null> {
  const weekStart = mondayOf(date);
  const existing = await threadIdFor(db, 'week', weekStart);
  if (existing && (await hasReply(db, existing))) return null;
  const threadId = existing ?? await createThread(db, 'week', `Semana del ${Number(weekStart.slice(8))}/${Number(weekStart.slice(5, 7))}`, weekStart);
  const prompt = `Escribí el resumen de la semana del ${weekStart} al ${addDays(weekStart, 6)}. Compará con la semana anterior.`;
  await kickoff(db, client, threadId, prompt, weekTemplate(weekStart), today, 'weekly_summary');
  return threadId;
}
