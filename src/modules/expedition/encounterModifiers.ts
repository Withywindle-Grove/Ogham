// The Reaction sheet's modifiers (the encounter loop, EN3b, enc-7 and SB-6; scene-build SB7, #1678; page 97, frames 97-G17
// and 97-G18). Information only: the caller's reaction modifier and the party's highest, read from the column the pack's
// `actions` step names, and that column's table. The GM chooses which to apply, if any, by hand: nothing here picks one,
// adds one to anything or is written anywhere. Below them, what the kindreds, classes and traits of the group change on
// the Surprise, Initiative and Reaction sheets (#2599), shown the same way (fe-1). Pure.
import type { Filled } from '../library/fills.ts';
import type { Bonus } from '../characters/bonusList.ts';
import { signedNumber } from '../characters/modifierColumns.ts';

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value);
const ROW = 'abilityModifiers.';

/** One character of the party as the sheets read it: its filled values (the score rows), and its bonuses (`bonusListOf`). */
export interface ReactionCharacter {
  id: string;
  name: string;
  filled: Filled;
  bonuses: readonly Bonus[];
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

/** The sheets of an encounter whose roll a kindred, a class or a trait may change. */
export type BonusSheet = 'surprise' | 'initiative' | 'reaction';

/** One line of "Modifier (Kindred or class)": everyone it holds for, the change in bold, then when it holds and who gives it. */
export interface BonusLine {
  who: readonly ReactionCharacter[];
  /** "+1", "Acts first on a tie,", "Surprised on a 1 only". */
  change: string;
  /** "with herons, from Bog folk". */
  rest: string;
}

/** Whether the setting rolls initiative for each character (07, `initiative.mode`), by the top rules set that says; else by side. */
export const rollsInitiativeForEach = (rulesSets: readonly Record<string, unknown>[]): boolean =>
  rulesSets.flatMap((rules) => (isRecord(rules.initiative) && typeof rules.initiative.mode === 'string' ? [rules.initiative.mode] : [])).at(-1) === 'individual';

/** The faces that surprise, from the highest one: the pack's number may be better or worse than the table's. */
function surprisedWords(highest: number): string {
  if (highest < 1) return 'Never surprised';
  return highest === 1 ? 'Surprised on a 1 only' : `Surprised on 1 ${highest === 2 ? 'or' : 'to'} ${highest}`;
}

/** What a bonus changes on a sheet: its words, a number that is higher the better it is, and whether two of them add up. */
function changeOn(sheet: BonusSheet, bonus: Bonus, forEach: boolean): { words: string; worth: number; adds: boolean } | null {
  if (sheet === 'surprise') return bonus.surprisedOn === undefined ? null : { words: surprisedWords(bonus.surprisedOn), worth: -bonus.surprisedOn, adds: false };
  const value = bonus[sheet];
  if (value === 'winsTies') return { words: 'Acts first on a tie', worth: 0, adds: false };
  // A bonus to a character's own roll says nothing where a side rolls once.
  if (value === undefined || (sheet === 'initiative' && !forEach)) return null;
  return { words: signedNumber(value), worth: value, adds: true };
}

/**
 * The lines of a sheet's "Modifier (Kindred or class)", in the party's order; those who share a line stand in it together.
 * Of two bonuses a character has for one situation only the better one stands; two that always hold both do where
 * they add up. `forEach`: the setting rolls initiative for each character.
 */
export function bonusLines(party: readonly ReactionCharacter[], sheet: BonusSheet, forEach: boolean): BonusLine[] {
  const lines: { who: ReactionCharacter[]; change: string; rest: string }[] = [];
  for (const character of party) {
    const all = character.bonuses.flatMap((bonus) => {
      const change = changeOn(sheet, bonus, forEach);
      return change ? [{ bonus, ...change }] : [];
    });
    const beaten = (b: (typeof all)[number], i: number) =>
      !(b.adds && b.bonus.when === null) &&
      all.some((o, n) => n !== i && o.adds === b.adds && o.bonus.when?.toLowerCase() === b.bonus.when?.toLowerCase() && (o.worth > b.worth || (o.worth === b.worth && n < i)));
    for (const { bonus, words, adds } of all.filter((b, i) => !beaten(b, i))) {
      const change = bonus.when === null && !adds ? `${words},` : words;
      const rest = `${bonus.when === null ? '' : `${bonus.when}, `}from ${bonus.source}`;
      // The same words twice for one character are two bonuses that add up (two abilities of a class), so two lines.
      const line = lines.find((l) => l.change === change && l.rest === rest && !l.who.includes(character));
      if (line) line.who.push(character);
      else lines.push({ who: [character], change, rest });
    }
  }
  return lines;
}
