// The traps of a place's book text (scene-build SB24, "In the place's text"; #1697): each hazard that names a row of the
// text (`hazards[].row`, 07 §2), by that row, with its kind and its chance as the trap's pop-up says them. A hazard with
// no row is words only: no pop-up and no state. The state is trapState.ts's. Pure.
import { readHazards, type HazardKind } from './hazards.ts';
import { facesWords } from './play.ts';

export interface TrapRow {
  /** The row of the book's text, which with the place names the trap (`TrapRef`). */
  rowId: string;
  name: string;
  /** Null where the pack marks none: the pop-up then says "Trap" alone. */
  kind: HazardKind | null;
  /** The faces it springs on and their die ("1–2", "d6"); null where the pack gives the trap no chance. */
  springs: { faces: string; die: string | null } | null;
}

/** A place's traps by their row; where two hazards name one row, the first. */
export function trapRowsOf(data: Record<string, unknown>): ReadonlyMap<string, TrapRow> {
  const traps = new Map<string, TrapRow>();
  for (const { row, name, kind, chance } of readHazards(data)) {
    if (row === null || traps.has(row)) continue;
    traps.set(row, { rowId: row, name, kind, springs: chance && chance.on.length > 0 ? { faces: facesWords(chance.on), die: chance.die ?? null } : null });
  }
  return traps;
}

/** The kind as a word (trp-1). */
export const trapKindWords = (kind: HazardKind | null): string => (kind === 'room' ? 'Room trap' : kind === 'treasure' ? 'Treasure trap' : 'Trap');
