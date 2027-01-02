// The setting's spell-book rule (spec magic-tab-spell-books, Implementation Decisions: The readers; 07 Options,
// `ruleKey: "spell-books"`). The campaign's choice of the option with that key says standard, advanced or none: a
// choice whose id has the word `standard` or `advanced` (as "advanced-books"). An option with neither word in its choices
// is a plain switch for the advanced rule: `on` is advanced, `off` is standard. Any other choice, or no such option, is
// none (no cap and no roll: the GM's word). The chosen choice's `notes` are the pack's words for the rule, shown as
// written. The advanced choice names its table (`tableId`, in the option's own pack), the score it is read by
// (`ability`, "INT") and its columns (`chanceColumn`, `capColumn`, `firstSpellsColumn`); its rows are read by the built
// table reader. The last one says how many first spells a caster from a book learns (#2632, `withFirstSpells`).
// Pure.
import { readTable, type ReadTable } from '../expedition/tables.ts';
import type { RuleGroup } from '../library/ruleGroups.ts';
import { groupChoice } from '../library/settingChoices.ts';
import { ofKindByRef } from '../library/stack.ts';
import { rollTableIds } from './firstSpells.ts';

export const SPELL_BOOKS_RULE_KEY = 'spell-books';

export type SpellBookRuleKind = 'standard' | 'advanced' | 'none';

export interface SpellBookRule {
  kind: SpellBookRuleKind;
  /** The chosen choice's name ("Standard books"); null for none. */
  name: string | null;
  /** The pack's words for the rule (the choice's `notes`), for the Notice; null when none are written, or for none. */
  words: string | null;
  /** Advanced: the score the table is read by ("INT"); null otherwise or when the choice names none. */
  ability: string | null;
  /** Advanced: the copy chance and the cap for each range of the score, in the table's order; empty otherwise. */
  rows: SpellBookRow[];
}

/** One row of the advanced table: a range of the score, its copy chance (a percent), its cap a level and its first spells. */
export interface SpellBookRow {
  min: number;
  max: number;
  /** The copy chance, 0 to 100; null when the cell can't be read as a percent. */
  chance: number | null;
  /** Spells a book holds at each level; null when the cell says no number ("—", no cap). */
  cap: number | null;
  /** How many first spells the caster learns; null when the cell says no number, or no column is named. */
  first: number | null;
}

interface SettingParts {
  readonly ruleGroups: readonly RuleGroup[];
  readonly all: readonly { kind: string; packEntryId: string; packId: string; data: Record<string, unknown> }[];
}

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value);
const text = (value: unknown): string | null => (typeof value === 'string' && value.trim() ? value.trim() : null);
const NONE: SpellBookRule = { kind: 'none', name: null, words: null, ability: null, rows: [] };

/** The kind that a choice id's own words say: `standard` or `advanced` as one of its hyphenated parts. */
function worded(choiceId: string): SpellBookRuleKind {
  const parts = choiceId.toLowerCase().split(/[-_\s]+/);
  return parts.includes('advanced') ? 'advanced' : parts.includes('standard') ? 'standard' : 'none';
}

/**
 * The kind a choice of the option says: its own words, else `on` (advanced) and `off` (standard) of a plain switch, an
 * option whose `choices` name neither rule. Beside a choice that does, `off` is no rule at all.
 */
export function spellBookKindOf(choiceId: string, choices: unknown): SpellBookRuleKind {
  const kind = worded(choiceId);
  if (kind !== 'none') return kind;
  if ((Array.isArray(choices) ? choices : []).some((c) => isRecord(c) && typeof c.id === 'string' && worded(c.id) !== 'none')) return 'none';
  const id = choiceId.toLowerCase();
  return id === 'on' ? 'advanced' : id === 'off' ? 'standard' : 'none';
}

/** The campaign's spell-book rule, from its choice of the option with `ruleKey: "spell-books"`. */
export function spellBookRuleOf(setting: SettingParts): SpellBookRule {
  const chosen = groupChoice(setting, SPELL_BOOKS_RULE_KEY);
  if (!chosen) return NONE;
  const option = setting.all.find((e) => e.kind === 'option' && e.packEntryId === chosen.optionId && e.packId === chosen.packId);
  const kind = spellBookKindOf(chosen.choiceId, option?.data.choices);
  if (kind === 'none') return NONE;
  const choice = (Array.isArray(option?.data.choices) ? option.data.choices : []).filter(isRecord).find((c) => c.id === chosen.choiceId) ?? {};
  const base = { kind, name: text(choice.name) ?? chosen.choiceId, words: text(choice.notes), ability: null, rows: [] };
  if (kind !== 'advanced') return base;
  const tables = setting.all.filter((e) => e.kind === 'table' && e.packId === chosen.packId);
  const entry = ofKindByRef(tables, 'table', choice.tableId);
  const table = entry ? readTable(entry.packEntryId, entry.packEntryId, entry.data) : null;
  return { ...base, ability: text(choice.ability), rows: table ? rowsOf(table, text(choice.chanceColumn), text(choice.capColumn), text(choice.firstSpellsColumn)) : [] };
}

/** The advanced table's row for the caster's score (the rule's `ability`); null under any other rule, or with no row. */
function rowFor(rule: SpellBookRule, scores: Readonly<Record<string, number>>): SpellBookRow | null {
  if (rule.kind !== 'advanced' || rule.ability === null) return null;
  const score = scores[rule.ability];
  if (typeof score !== 'number' || !Number.isInteger(score)) return null;
  return rule.rows.find((r) => score >= r.min && score <= r.max) ?? null;
}

/** The copy chance (a percent) for the caster's scores: advanced books only; null means no roll. */
export function copyChanceOf(rule: SpellBookRule, scores: Readonly<Record<string, number>>): number | null {
  return rowFor(rule, scores)?.chance ?? null;
}

/**
 * How many spells a book holds at a spell level, null for no cap. Standard: the caster's spells a day at that level
 * (`slots`, as `slotsOf` reads them; 0 where none). Advanced: the table's figure for the caster's score, the same at
 * every level. None: no cap. Level 0 (cantrips) is never capped by this rule.
 */
export function bookCapAt(rule: SpellBookRule, level: number, caster: { readonly slots: readonly number[]; readonly scores: Readonly<Record<string, number>> }): number | null {
  if (!Number.isInteger(level) || level < 1) return null;
  if (rule.kind === 'standard') return caster.slots[level - 1] ?? 0;
  return rowFor(rule, caster.scores)?.cap ?? null;
}

/**
 * A class's data with the number of first spells that the advanced table gives for these scores (#2632): on the class's
 * own pick at creation (`firstSpells.choose`), or, for a class that begins to cast later (`fromLevel`), on what it learns
 * at that level (its `learnByLevel` row). A class with neither has its first spells on the first row that it learns by
 * (#2811): the option for level-0 spells may let it cast from level 1 and leave its book to a later level. Level-0 spells
 * are not in the count. Only a caster from a spell book, and only where the table says a number: any other class, one
 * that rolls its first spells, or another rule or score leaves the data as it is.
 */
export function withFirstSpells(rule: SpellBookRule, klass: Record<string, unknown>, scores: Readonly<Record<string, number>>): Record<string, unknown> {
  const casting = isRecord(klass.spellcasting) ? klass.spellcasting : null;
  const count = casting?.type === 'book' ? (rowFor(rule, scores)?.first ?? null) : null;
  if (!casting || count === null) return klass;
  const first = isRecord(casting.firstSpells) ? casting.firstSpells : null;
  const late = typeof casting.fromLevel === 'number' && casting.fromLevel > 1 ? casting.fromLevel : null;
  if (late === null && first && typeof first.choose === 'number' && first.choose > 0) return { ...klass, spellcasting: { ...casting, firstSpells: { ...first, choose: count } } };
  const raw = casting.learnByLevel ?? casting.knownByLevel;
  const rows: unknown[] = Array.isArray(raw) ? raw : [];
  const at = late ?? (rollTableIds(first?.rollTable).length > 0 ? null : firstLearnedAt(rows));
  if (at === null) return klass;
  return { ...klass, spellcasting: { ...casting, learnByLevel: [{ level: at, count }, ...rows.filter((r) => !isRecord(r) || r.level !== at)] } };
}

/** The lowest level at which the rows give a spell, from level 2, as the step reads them (`learnRows`, firstSpells.ts); null for none. */
function firstLearnedAt(rows: readonly unknown[]): number | null {
  const levels = rows.flatMap((r) => (isRecord(r) && Number.isInteger(r.level) && (r.level as number) >= 2 && Number.isInteger(r.count) && (r.count as number) > 0 ? [r.level as number] : []));
  return levels.length > 0 ? Math.min(...levels) : null;
}

/** The table's rows with a range, each read in the named columns (a cell's column found by its label, case aside). */
function rowsOf(table: ReadTable, chanceColumn: string | null, capColumn: string | null, firstColumn: string | null): SpellBookRow[] {
  const at = (label: string | null) => (label === null ? -1 : table.columns.findIndex((c) => c.toLowerCase() === label.toLowerCase()));
  const chanceAt = at(chanceColumn);
  const capAt = at(capColumn);
  const firstAt = at(firstColumn);
  return table.rows.flatMap((row) => {
    if (row.min === null || row.max === null) return [];
    const chance = chanceAt < 0 ? null : percentOf(row.cells[chanceAt]);
    const cap = capAt < 0 ? null : countOf(row.cells[capAt]);
    const first = firstAt < 0 ? null : countOf(row.cells[firstAt]);
    return [{ min: row.min, max: row.max, chance, cap, first }];
  });
}

/** "65%" or "65": 65; null for anything else, or outside 0 to 100. */
function percentOf(cell: string | undefined): number | null {
  const found = /^(\d{1,3})\s*%?$/.exec(cell?.trim() ?? '');
  const n = found ? Number(found[1]) : NaN;
  return n >= 0 && n <= 100 ? n : null;
}

/** "6": 6; null for anything that isn't a whole number ("—", blank). */
function countOf(cell: string | undefined): number | null {
  const found = /^(\d{1,4})$/.exec(cell?.trim() ?? '');
  return found ? Number(found[1]) : null;
}
