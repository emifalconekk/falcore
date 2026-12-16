// How each kind of sleep goal reads and is typed in.
import type { SleepGoalKind } from '@panel/core';
import { num } from './format';

type Kind = {
  name: string;
  text: (target: string | number) => string;
  field: string;
  time: boolean;
  example: string;
};

const decimals = (v: number) => num(v, v % 1 ? 1 : 0);

export const SLEEP_GOALS: Record<SleepGoalKind, Kind> = {
  bedtime: { name: 'Acostarte', text: (t) => `Acostarte antes de las ${t}`, field: 'Acostarte antes de', time: true, example: '00:30' },
  wake: { name: 'Levantarte', text: (t) => `Levantarte antes de las ${t}`, field: 'Levantarte antes de', time: true, example: '08:00' },
  hours: { name: 'Horas dormidas', text: (t) => `Dormir ${decimals(t as number)} h o más`, field: 'Dormir al menos (horas)', time: false, example: '7,5' },
  score: { name: 'Puntaje de sueño', text: (t) => `Puntaje de ${t} o más`, field: 'Puntaje mínimo', time: false, example: '80' },
  regularity: { name: 'Regularidad', text: (t) => `Acostarte a la misma hora, ±${t} min`, field: 'Margen (minutos)', time: false, example: '30' },
};

/** What was typed, as the API wants it: "07:30" stays text, "7,5" becomes 7.5. */
export function parseTarget(kind: SleepGoalKind, typed: string): string | number | null {
  if (SLEEP_GOALS[kind].time) return /^\d{2}:\d{2}$/.test(typed) ? typed : null;
  const value = Number(typed.replace(',', '.'));
  return typed.trim() && Number.isFinite(value) ? value : null;
}
