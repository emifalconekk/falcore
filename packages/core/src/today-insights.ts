// Small calculations behind Today's cards and sheets: the app computes, the coach explains.
const DAY_MS = 86_400_000;

export function daysUntil(from: string, to: string): number {
  return Math.round((Date.parse(to) - Date.parse(from)) / DAY_MS);
}

const mean = (values: number[]) => (values.length ? values.reduce((a, b) => a + b, 0) / values.length : null);

/** Average of `value` on days whose `key` reaches the threshold, and on the rest (e.g. battery charged after good vs poor sleep). */
export function averageSplit(days: { key: number | null; value: number | null }[], threshold: number) {
  const known = days.filter((d): d is { key: number; value: number } => d.key !== null && d.value !== null);
  const above = known.filter((d) => d.key >= threshold).map((d) => d.value);
  const below = known.filter((d) => d.key < threshold).map((d) => d.value);
  return { above: mean(above), below: mean(below), aboveCount: above.length, belowCount: below.length };
}

/** Latest weight minus the last weight logged at least `days` before it. */
export function kgChange(series: { date: string; kg: number }[], days: number): number | null {
  const latest = series.at(-1);
  if (!latest) return null;
  const older = series.filter((p) => daysUntil(p.date, latest.date) >= days).at(-1);
  return older ? Math.round((latest.kg - older.kg) * 10) / 10 : null;
}

/** Km run this week, how many planned runs are done, and the runs outside the plan. */
export function weekTotals(days: { status: 'planned' | 'done' | 'missed' | null; km: number }[]) {
  return {
    km: Math.round(days.reduce((sum, d) => sum + d.km, 0) * 10) / 10,
    done: days.filter((d) => d.status === 'done').length,
    planned: days.filter((d) => d.status !== null).length,
    extra: days.filter((d) => d.km > 0 && d.status !== 'done').length,
  };
}

/** The closest race goal from today on, if any. */
export function nextRace<G extends { kind: string; date: string | null }>(goals: G[], today: string): G | null {
  return goals.filter((g) => g.kind === 'race' && g.date !== null && g.date >= today).sort((a, b) => a.date!.localeCompare(b.date!))[0] ?? null;
}
