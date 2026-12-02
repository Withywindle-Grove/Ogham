// The row for a level (spec setting-format, A-D3): of a pack's `byLevel` rows, the one with the highest whole `level`
// at or below the character's counts. A row with no whole `level` is passed over; null when every row is higher. The
// one function for new readers; older readers still write it inline (moving them is not ticket #368's). Pure.

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value);

export function rowAtLevel(rows: unknown, level: number): (Record<string, unknown> & { level: number }) | null {
  if (!Array.isArray(rows)) return null;
  let best: (Record<string, unknown> & { level: number }) | null = null;
  for (const row of rows) {
    if (!isRecord(row)) continue;
    const at = row.level;
    if (typeof at !== 'number' || !Number.isInteger(at) || at > level) continue;
    if (!best || at > best.level) best = { ...row, level: at };
  }
  return best;
}
