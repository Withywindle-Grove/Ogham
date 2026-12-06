// The Actions sheet's Modifier lines (the encounter loop, EN3b: docs/specs/encounter-loop.md, "EN3. The run of sheets",
// The Modifier lines; enc-7 and SB-6 of docs/design/rulings/encounter-loop-a-2026-12-05.md; page 65, 65-6 A and B).
// Information only: the caller's reaction modifier and the party's highest, read from the column the pack's `actions`
// step names, each as a value and who it is. The GM chooses which to apply, if any, by hand: nothing here picks one,
// adds one to anything or is written anywhere. Pure.
import type { Filled } from '../library/fills.ts';
import { signedNumber } from '../characters/modifierColumns.ts';

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value);

/** One character of the party as the lines read it: its filled values (the score rows the sheet's pop-ups read). */
export interface ReactionCharacter {
  id: string;
  name: string;
  filled: Filled;
}

/** One Modifier line: the value ("+1", "—") and who it is ("Wren (the caller)"). */
export interface ReactionModifierLine {
  value: string;
  who: string;
}

/** A character's figure in the column, from the first score row that carries it (as the score pop-up reads a column); null with none. */
export function reactionModifierOf(filled: Filled, column: string): number | null {
  for (const [name, row] of Object.entries(filled)) {
    if (name.startsWith('abilityModifiers.') && isRecord(row) && typeof row[column] === 'number') return row[column];
  }
  return null;
}

/**
 * The two lines (enc-7): the caller's, then the party's highest, every character sharing it named; one line when the
 * caller is the highest alone; "— · No caller" with none. With no character carrying the column, no highest line.
 */
export function reactionModifierLines(party: readonly ReactionCharacter[], callerId: string | null, column: string): ReactionModifierLine[] {
  const values = party.map((c) => ({ c, value: reactionModifierOf(c.filled, column) }));
  const known = values.filter((v): v is { c: ReactionCharacter; value: number } => v.value !== null);
  const top = known.length > 0 ? Math.max(...known.map((v) => v.value)) : null;
  const highest = top === null ? [] : known.filter((v) => v.value === top).map((v) => v.c);
  const caller = values.find((v) => v.c.id === callerId) ?? null;
  if (caller && highest.length === 1 && highest[0] === caller.c) return [{ value: signedNumber(top!), who: `${caller.c.name} (the caller, and the party’s highest)` }];
  const first = caller ? { value: caller.value === null ? '—' : signedNumber(caller.value), who: `${caller.c.name} (the caller)` } : { value: '—', who: 'No caller' };
  return top === null ? [first] : [first, { value: signedNumber(top), who: `${highest.map((c) => c.name).join(', ')} (the party’s highest)` }];
}
