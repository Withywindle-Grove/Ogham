// Turning, read from the class (spec magic-tab-read-and-cast, The readers; 07 classes `abilities[].turning` with its
// `turningTableId`, mp-11 to mp-13; 11 G-138). The class's turning ability names a table laid out by the turner's level
// and the creatures' Hit Dice (a `matrix`); at the character's level its row gives, per Hit Dice column, a number to
// reach or the pack's automatic result ("S"), or nothing (a cell with no chance). A turning ability with no such table
// (the result-band shape) gives its words and its die only. The die is the pack's own field (`turning.die`, #1291). With
// no such field it is the table's own where it has one (a band table; a turning matrix carries no `die`, ds4-Fa), else the
// one die its description, or the ability's words, names; two different dice named, or none, is no die (never guessed). No words of the app's own: the screens hold them. Pure.
import { plainTrimmed } from '../library/linkMarks.ts';
import { readTable, rangeOf } from '../expedition/tables.ts';
import { powerIconOf } from '../library/magicTabFields.ts';
import { readTraitNote, type RuleText } from '../library/ruleText.ts';
import type { SetIconName } from '../../ui/iconSet.ts';
import { limitedAbilities } from './playState.ts';

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value);
const text = (value: unknown): string | null => plainTrimmed(value) || null;

/** One Hit Dice column the turner can affect: a number to reach on the die, or the pack's automatic result as written. */
export type TurnTarget = { column: string; roll: number } | { column: string; auto: string };

/** A kind the turner cannot affect at this level: a cell with no chance. */
export type TurnNever = { column: string; never: true };

export interface Turning {
  /** The ability's name: its pin key and its spent uses' key, as every trait's (`character.useAbility`). */
  name: string;
  /** The ability's words, as the trait's row reads them. */
  words: string;
  /** The ability's words as the pack sets them out, for the pop-up; null without any. */
  text: RuleText | null;
  /** The table's own words on how to read it (its description); '' without. */
  tableWords: string;
  /** The page the pack names, the ability's own, else its class's; '' without. */
  page: string;
  /** The pack's icon for the ability, else the sun (`powerIconOf`). */
  icon: SetIconName;
  /** "d20", "2d6"…; null when neither the pack's field, the table nor the words name one die. */
  die: string | null;
  /** The targets at the character's level, in the table's column order; null without a matrix (words and die only). */
  targets: TurnTarget[] | null;
  /** Every kind the table names, in its order, one the turner cannot affect too (104-E9); null without a matrix. */
  kinds: (TurnTarget | TurnNever)[] | null;
  /** A limit on attempts and when it comes back (`turning.uses`, else the ability's `uses`); null without. */
  uses: { count: number; per: string } | null;
  /** The pack's outcome words for the log's chips (`turning.outcomes`). */
  outcomes: string[];
  /** The pack's special case (`turning.note`), shown, never matched; '' without. */
  note: string;
}

/**
 * The uses the app counts: none for a turning allowed once a turn. The app does not see a turn or a round pass for one
 * ability, so a count would never come back, and a rule may allow a second roll in the next round. Its limit stays in
 * the pack's words, for the table.
 */
export const countedUses = (turning: Pick<Turning, 'uses'>): Turning['uses'] => (turning.uses?.per.toLowerCase() === 'turn' ? null : turning.uses);

/** A table by id, as the setting holds it: its name and data; null when the setting has none of that id. */
export type TableOf = (id: string) => { name: string; data: Record<string, unknown> } | null;

/** The class's turning ability the character has at `level`: one with `turning` or `turningTableId`, from its `fromLevel`. */
function turningAbility(klass: Record<string, unknown> | null, level: number): Record<string, unknown> | null {
  const abilities = Array.isArray(klass?.abilities) ? klass.abilities.filter(isRecord) : [];
  return abilities.find((a) => (isRecord(a.turning) || text(a.turningTableId) !== null) && text(a.name) !== null && !(typeof a.fromLevel === 'number' && a.fromLevel > level)) ?? null;
}

/** Whether the class turns at `level` (the Magic tab's presence, `hasSpells`). */
export const turnsAt = (klass: Record<string, unknown> | null, level: number): boolean => turningAbility(klass, level) !== null;

const NO_CHANCE = /^[-–—\s]*$/u;

/** One cell: a number ("7", "7+") to reach, no chance ("—", blank), else the pack's automatic result. */
function kindOf(column: string, cell: string): TurnTarget | TurnNever {
  const plain = plainTrimmed(cell);
  if (NO_CHANCE.test(plain)) return { column, never: true };
  const n = /^(\d+)\s*\+?$/.exec(plain);
  return n ? { column, roll: Number(n[1]) } : { column, auto: plain };
}

/** The one die a text names ("Roll d20…", "1d20"); null for none, or for two different ones. */
function dieIn(...texts: (string | null)[]): string | null {
  const dice = new Set(texts.flatMap((t) => [...(t ?? '').matchAll(/\b\d*d(\d+)\b/giu)].map((m) => `d${m[1]}`)));
  return dice.size === 1 ? [...dice][0]! : null;
}

/** The dice of `turning.die` (#1291; the pack checker reads it here too): "d20", "2d6" ("1d20" is "d20"); null for anything else. */
export function turningDie(raw: unknown): string | null {
  const m = typeof raw === 'string' ? /^([1-9]\d*)?d([1-9]\d*)$/i.exec(raw.trim()) : null;
  return m && `${m[1] && m[1] !== '1' ? m[1] : ''}d${m[2]}`;
}

/** `{ count, per }` with a whole count of 1 or more; null otherwise. */
function usesOf(raw: unknown): { count: number; per: string } | null {
  if (!isRecord(raw) || typeof raw.count !== 'number' || !Number.isInteger(raw.count) || raw.count < 1) return null;
  return { count: raw.count, per: text(raw.per) ?? '' };
}

/** The class's turning at the character's level; null when the class has no turning ability at that level. */
export function turningOf(klass: Record<string, unknown> | null, level: number, tables: TableOf): Turning | null {
  const ability = turningAbility(klass, level);
  if (!ability) return null;
  const name = text(ability.name)!;
  const turning = isRecord(ability.turning) ? ability.turning : {};
  const note = readTraitNote(ability.note);
  const words = note.words || (text(ability.notes) ?? '');
  const tableId = text(ability.turningTableId);
  const entry = tableId ? tables(tableId) : null;
  const table = entry ? readTable(tableId!, entry.name, entry.data) : null;
  const matrix = table && table.columns.length > 0 && table.rows.some((r) => r.results.length > 0) ? table : null;
  const row = matrix?.rows.find((r) => {
    const span = r.min !== null ? { min: r.min, max: r.max ?? r.min } : rangeOf(r.label);
    return span !== null && span.min <= level && level <= span.max;
  });
  const kinds = matrix ? matrix.columns.map((column, i) => kindOf(column, row?.results[i] ?? '')) : null;
  const targets = kinds?.filter((k): k is TurnTarget => !('never' in k)) ?? null;
  // Read as any ability's, or a limit of once a turn, which is not counted, would not be read here either.
  const ownUses = limitedAbilities({ abilities: [{ ...ability, turning: null, turningTableId: null }] }, null, level)[0];
  return {
    name,
    words,
    text: (note.words && note.blocks) || words || null,
    tableWords: (matrix && table?.description) || '',
    page: text(ability.source) ?? text(klass?.source) ?? '',
    icon: powerIconOf(ability),
    die: turningDie(turning.die) ?? (table?.die && !matrix ? table.die : dieIn(table?.description ?? null, words)),
    targets,
    kinds,
    uses: usesOf(turning.uses) ?? (ownUses ? { count: ownUses.uses, per: ownUses.refill } : null),
    outcomes: Array.isArray(turning.outcomes) ? turning.outcomes.flatMap((o) => text(o) ?? []) : [],
    note: text(turning.note) ?? '',
  };
}
