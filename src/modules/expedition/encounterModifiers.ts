// The Reaction sheet's modifiers (the encounter loop, EN3b, enc-7 and SB-6; scene-build SB7, #1678; page 97, frames 97-G17
// and 97-G18). Information only: the caller's reaction modifier and the party's highest, read from the column the pack's
// `actions` step names, and that column's table. The GM chooses which to apply, if any, by hand: nothing here picks one,
// adds one to anything or is written anywhere. Pure.
import type { Filled } from '../library/fills.ts';
import { signedNumber } from '../characters/modifierColumns.ts';

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value);
const ROW = 'abilityModifiers.';

/** One character of the party as the sheet reads it: its filled values (the score rows the sheet's pop-ups read). */
export interface ReactionCharacter {
  id: string;
  name: string;
  filled: Filled;
}

/** A character's figure in the column, and the ability whose row carries it. */
export interface ReactionModifier {
  value: number;
  ability: string;
}

/** Who has a modifier: one character, or those who share the highest; no `modifier` where the character has none. */
export interface ModifierOf {
  who: readonly ReactionCharacter[];
  modifier: ReactionModifier | null;
}

/** A figure as the sheet writes it: "+1", "−2", and "0" with no sign. */
export const modifierWords = (value: number): string => (value === 0 ? '0' : signedNumber(value));

/** A character's figure in the column, from the first score row that carries it (as the score pop-up reads a column); null with none. */
export function reactionModifierOf(filled: Filled, column: string): ReactionModifier | null {
  for (const [name, row] of Object.entries(filled)) {
    if (name.startsWith(ROW) && isRecord(row) && typeof row[column] === 'number') return { value: row[column], ability: name.slice(ROW.length) };
  }
  return null;
}

/**
 * The caller's modifier and the party's highest (enc-7), every character sharing the highest named. `caller` is null with
 * no caller; `highest` is null where no character carries the column.
 */
export function reactionModifiers(party: readonly ReactionCharacter[], callerId: string | null, column: string): { caller: ModifierOf | null; highest: ModifierOf | null } {
  const all = party.map((c) => ({ c, modifier: reactionModifierOf(c.filled, column) }));
  const known = all.flatMap(({ c, modifier }) => (modifier ? [{ c, modifier }] : []));
  const top = known.length > 0 ? Math.max(...known.map((k) => k.modifier.value)) : null;
  const highest = known.filter((k) => k.modifier.value === top);
  const caller = all.find(({ c }) => c.id === callerId);
  return {
    caller: caller ? { who: [caller.c], modifier: caller.modifier } : null,
    highest: highest.length > 0 ? { who: highest.map((k) => k.c), modifier: highest[0]!.modifier } : null,
  };
}

/** An ability's own table of the column: each range of scores and its modifier, as the book prints them. */
export interface ModifierTable {
  ability: string;
  rows: { range: string; words: string }[];
}

/** The tables that carry the column, one an ability, each from the top rules set that has it (`rulesSets` lowest first). */
export function modifierTablesOf(rulesSets: readonly Record<string, unknown>[], column: string): ModifierTable[] {
  const found = new Map<string, ModifierTable>();
  for (const rules of rulesSets) {
    if (!isRecord(rules.abilityModifiers)) continue;
    for (const [ability, raw] of Object.entries(rules.abilityModifiers)) {
      const rows = (Array.isArray(raw) ? raw : []).flatMap((row) => {
        const value = isRecord(row) ? row[column] : undefined;
        const range = isRecord(row) ? row.range : undefined;
        if (typeof value !== 'number' || (typeof range !== 'number' && typeof range !== 'string')) return [];
        return [{ range: String(range).trim().replace(/\s*-\s*/, '–'), words: modifierWords(value) }];
      });
      if (rows.length > 0) found.set(ability, { ability, rows });
    }
  }
  return [...found.values()];
}
