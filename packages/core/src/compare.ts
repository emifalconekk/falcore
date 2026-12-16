// Comparing groups without assuming: small groups are not compared, and a difference counts only when it is bigger than the normal spread.
export const MIN_CASES = 5;

export type ComparedGroup = { label: string; n: number; mean: number | null };
export type Comparison = { verdict: 'clear' | 'unclear' | 'few'; groups: ComparedGroup[] };

const mean = (xs: number[]) => xs.reduce((a, b) => a + b, 0) / xs.length;

/** Within-group standard deviation, pooled across the groups being compared. */
function pooledSd(groups: number[][]): number {
  const dof = groups.reduce((n, g) => n + g.length - 1, 0);
  const squares = groups.reduce((sum, g) => {
    const m = mean(g);
    return sum + g.reduce((s, x) => s + (x - m) ** 2, 0);
  }, 0);
  return Math.sqrt(squares / dof);
}

/** "clear" only when the gap between the highest and lowest mean is bigger than the normal spread between similar cases. */
export function compareGroups(groups: { label: string; values: number[] }[]): Comparison {
  const enough = groups.filter((g) => g.values.length >= MIN_CASES).map((g) => g.values);
  const shown = groups.map((g) => ({ label: g.label, n: g.values.length, mean: g.values.length >= MIN_CASES ? Math.round(mean(g.values) * 10) / 10 : null }));
  if (enough.length < 2) return { verdict: 'few', groups: shown };
  const means = enough.map(mean);
  const gap = Math.max(...means) - Math.min(...means);
  return { verdict: gap > pooledSd(enough) ? 'clear' : 'unclear', groups: shown };
}
