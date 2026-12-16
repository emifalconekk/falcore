// Each kind of reply has its shape: a guide for the text, and fixed blocks the code adds even if the coach does not ask.
import type { SessionKind } from './plan';

export type ReplyTemplate = { guide: string; fixed: string[] };

const RUN: Record<SessionKind, (id: string) => ReplyTemplate> = {
  easy: () => ({ guide: 'Rodaje suave: 2 o 3 líneas. Si cumplió, decilo y qué sigue; sin gráficas.', fixed: [] }),
  quality: () => ({ guide: 'Calidad (series o umbral): veredicto, contexto y qué cambia, entre 100 y 150 palabras.', fixed: [] }),
  long: (id) => ({ guide: 'Larga: veredicto, cómo aguantó la base y qué cambia, entre 100 y 150 palabras.', fixed: [`[[block similar ${id}]]`] }),
  test: () => ({ guide: 'Test: el tiempo, el VDOT nuevo y cuánto falta para la meta.', fixed: ['[[block trend vdot month]]'] }),
};

/** `kind` is the plan session the run fulfilled; null when it was outside the plan. */
export function runTemplate(kind: SessionKind | null, activityId: string): ReplyTemplate {
  if (kind === null) return { guide: 'Corrida fuera del plan: 2 o 3 líneas, si sumó fatiga y cómo cuenta en la carga de la semana.', fixed: [] };
  return RUN[kind](activityId);
}

export function weekTemplate(monday: string): ReplyTemplate {
  return { guide: 'Resumen semanal: lo cumplido en una línea y una sola cosa a cuidar la semana que viene.', fixed: [`[[block week ${monday}]]`] };
}
