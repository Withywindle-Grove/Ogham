// Marching order, worked out (M5 step 8; docs/05 "Expeditions, time and light"; one file since SB12, #1656): the party
// walks one behind the other, front first. Pure: no database. The expedition module keeps it
// (src/modules/expedition/marchingPlay.ts); it lives in core because the log's words use it (core never imports a module).
// Orders stored before SB12 hold rows of one to three side by side. `readRows` is the one place that knows it: it reads
// them as one file, front row first, each row left to right, so every reader gets rows of one, and a change writes them.

/** Front to back; each row holds one character id (stored rows may hold up to three: `readRows`). */
export type Rows = string[][];

/** Rows as stored, read leniently as one file: anything that isn't a list of lists of ids is left out, and no id comes twice. */
export function readRows(value: unknown): Rows {
  if (!Array.isArray(value)) return [];
  const ids = value.flatMap((row: unknown) => (Array.isArray(row) ? row.filter((id): id is string => typeof id === 'string') : []));
  return [...new Set(ids)].map((id) => [id]);
}

/**
 * The order as it shows for this party: who is no longer in it is left out, and who isn't in it yet (a newly approved
 * character, a new hireling) joins at the back, in the order given.
 */
export function arrange(rows: Rows, party: readonly string[]): Rows {
  const here = new Set(party);
  const kept = readRows(rows).filter(([id]) => here.has(id!));
  const placed = new Set(kept.flat());
  return [...kept, ...party.filter((id) => !placed.has(id)).map((id) => [id])];
}

/** The rows with the one at `from` moved to `to` (a drag, or the list's up and down). */
export function moveRow(rows: Rows, from: number, to: number): Rows {
  const next = rows.map((row) => [...row]);
  if (from === to || from < 0 || to < 0 || from >= next.length || to >= next.length) return next;
  const [row] = next.splice(from, 1);
  next.splice(to, 0, row!);
  return next;
}

export const sameRows = (a: Rows, b: Rows): boolean => JSON.stringify(a) === JSON.stringify(b);

/** "Ash", "Ash and Wren", "Ash, Wren and Moss". */
export function namesWords(names: readonly string[]): string {
  if (names.length <= 1) return names[0] ?? 'someone';
  return `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`;
}

/** "to the front", "to the back", "to place 3". */
const placeWords = (index: number, count: number) => (index === 0 ? 'to the front' : index === count - 1 ? 'to the back' : `to place ${index + 1}`);

/**
 * What a change to the order did, in words for the log ("moved Ash to the front"), or "changed the marching order" when
 * it's more than one move. Characters missing from `before` (they joined since it was saved) count as at its back, as
 * the order shows them.
 */
export function moveWords(before: Rows, after: Rows, name: (id: string) => string): string {
  const now = readRows(after);
  const was = arrange(before, now.flat());
  for (let to = 0; to < now.length; to += 1) {
    const from = was.findIndex(([id]) => id === now[to]![0]);
    if (from !== to && sameRows(moveRow(was, from, to), now)) return `moved ${name(now[to]![0]!)} ${placeWords(to, now.length)}`;
  }
  return 'changed the marching order';
}
