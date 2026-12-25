/** INSERT ... ON CONFLICT DO UPDATE for a plain object whose keys are column names. With `keepKnown`, a null never replaces a stored value. */
export function upsert(db: D1Database, table: string, key: string, row: Record<string, unknown>, { keepKnown = false } = {}): D1PreparedStatement {
  const columns = Object.keys(row);
  const updates = columns.filter((c) => c !== key).map((c) => keepKnown ? `${c} = COALESCE(excluded.${c}, ${table}.${c})` : `${c} = excluded.${c}`);
  const sql = `INSERT INTO ${table} (${columns.join(', ')}) VALUES (${columns.map(() => '?').join(', ')}) ON CONFLICT (${key}) DO UPDATE SET ${updates.join(', ')}`;
  return db.prepare(sql).bind(...columns.map((c) => row[c] ?? null));
}
