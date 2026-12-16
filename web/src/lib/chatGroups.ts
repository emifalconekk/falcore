// The chat list reads like WhatsApp: pinned on top, then by how recent.
import { addDays, mondayOf } from '@panel/core';

export const CHAT_GROUPS = ['Fijadas', 'Hoy', 'Ayer', 'Esta semana', 'Este mes', 'Anteriores'] as const;
export type ChatGroup = (typeof CHAT_GROUPS)[number];

/** The local calendar day of an instant, as YYYY-MM-DD. */
export function localDay(at: Date): string {
  return at.toLocaleDateString('sv-SE');
}

export function chatGroup(updatedAt: string, pinned: boolean, now = new Date()): ChatGroup {
  if (pinned) return 'Fijadas';
  const day = localDay(new Date(updatedAt));
  const today = localDay(now);
  if (day === today) return 'Hoy';
  if (day === addDays(today, -1)) return 'Ayer';
  if (day >= mondayOf(today)) return 'Esta semana';
  if (day.slice(0, 7) === today.slice(0, 7)) return 'Este mes';
  return 'Anteriores';
}
