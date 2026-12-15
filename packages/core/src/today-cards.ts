/** The cards Today can show, in the order a new user sees them. */
export const TODAY_CARDS = ['run', 'vdot', 'sueno', 'battery', 'hrv', 'fc', 'gym', 'calories', 'week', 'lastRun', 'race', 'load', 'steps', 'weight'] as const;
export type TodayCard = (typeof TODAY_CARDS)[number];

/** Cards you get until you edit Today: the original layout. Load and steps are extra. */
export const DEFAULT_TODAY_CARDS: TodayCard[] = ['run', 'vdot', 'sueno', 'battery', 'hrv', 'fc', 'gym', 'calories'];

export function validTodayCards(cards: unknown): cards is TodayCard[] {
  return Array.isArray(cards)
    && cards.every((c) => (TODAY_CARDS as readonly unknown[]).includes(c))
    && new Set(cards).size === cards.length;
}

/** Acute:chronic load ratio read against the usual 0.8–1.3 band. */
export function loadZone(ratio: number): 'low' | 'steady' | 'high' {
  if (ratio < 0.8) return 'low';
  return ratio > 1.3 ? 'high' : 'steady';
}
