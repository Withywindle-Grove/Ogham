// A roll a class makes at each level after the first (#2569, part 1; drawing approved 30 Dec 2026): `spellcasting.runeRoll`
// names a table; the row tapped may lead to a second table, and a row that leads nowhere and gives no spell is a miss,
// which is a made choice too. The player rolls at the table and taps: nothing is added up, and a row the character has
// already may come again. A kindred's growth (part 2) is the same roll, on one table that gives words. Pure.
import { levelNameOf } from './levelNames.ts';
import { resultColumn, rowRange, spellChoice, type SpellChoice, type SpellEntry } from './firstSpells.ts';
import { readRow, readTable, rowLeadsTo, tableLookup } from '../expedition/tables.ts';
import { rangeOf, type CreationTable } from './kindredTables.ts';
import { runesListIdOf } from './powers.ts';
import { ofKindByRef } from '../library/stack.ts';
import { knownListId } from '../library/minorCaster.ts';

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value);
const text = (value: unknown): string => (typeof value === 'string' ? value.trim() : '');

/** One row of a level's roll: its range, its words, the spells it gives, and the table it leads to. */
export interface LevelRollRow {
  /** The row in its table, by its range (kept on the level's record, so an Undo opens the roll again). */
  key: string;
  range: string;
  /** The row's words, else the name of the table it opens. */
  result: string;
  spells: SpellChoice[];
  /** The character has what it gives: the row says so, and can be tapped all the same. */
  yours: boolean;
  next: string | null;
  /** What the setting rules on this device lack, so the row can't be taken: one of its spells, or the table it names. */
  lacks: 'spell' | 'table' | null;
}

export interface LevelRollTable {
  id: string;
  name: string;
  die: string;
  /** The word over its results. */
  column: string;
  /** The table's own note, in the pack's words ("Wardens of levels 4 to 7 add 1…"); '' without. */
  note: string;
  rows: LevelRollRow[];
}

export interface LevelRollPlan {
  /** The choice's name, the class's own list ("Fen signs"), else the table's. */
  name: string;
  /** The pack's word for one of them ("sign"), when its list has a single one for every level; null: none. */
  one: string | null;
  first: string;
  tables: Record<string, LevelRollTable>;
  /** The class's id and its list's, for a spell's words by class. */
  keys: string[];
}

/** A row tapped, by its table. */
export interface LevelRollStep {
  table: string;
  row: string;
}

/** More tables in a row than any roll needs: a pack whose tables lead in a ring stops here. */
const MOST_TABLES = 6;

/** The table id of a class's roll at each level after the first; null when it has none. */
export function runeRollOf(klass: Record<string, unknown> | null): string | null {
  const casting = isRecord(klass?.spellcasting) ? klass.spellcasting : null;
  return text(casting?.runeRoll) || null;
}

/** The one word a list has for its spells at every level it names; null when it names none, or more than one. */
function oneWord(list: SpellEntry | undefined): string | null {
  const levels = Object.keys(isRecord(list?.data.levelNames) ? list.data.levelNames : {});
  const words = [...new Set(levels.flatMap((level) => levelNameOf(list, Number(level))?.one ?? []))];
  return words.length === 1 ? words[0]! : null;
}

/**
 * The roll of this class, from the tables this device can read; null when the class has none, or when its first table
 * can't be read (the choice then says to ask the GM).
 */
export function levelRollPlan(
  klass: Record<string, unknown> | null,
  level: number,
  setting: { spells: readonly SpellEntry[]; lists: readonly SpellEntry[]; tables: readonly SpellEntry[] },
  held: readonly string[],
): LevelRollPlan | null {
  const wanted = runeRollOf(klass);
  const casting = isRecord(klass?.spellcasting) ? klass.spellcasting : {};
  const find = (id: string) => ofKindByRef(setting.tables, 'table', id);
  if (!wanted || !find(wanted)) return null;
  // The runes of a class whose powers are on another list (#2521): the roll is for those.
  const listId = runesListIdOf(casting) || text(casting.listId) || knownListId(casting);
  const list = ofKindByRef(setting.lists, 'spellList', listId);
  const keys = [text(klass?.id), listId].filter(Boolean);
  const known = tableLookup(setting.tables.map((t) => t.packEntryId));
  const listLevels = Array.isArray(list?.data.levels) ? list.data.levels.filter(isRecord) : [];
  /** The spell's own level on the class's list; 1 for one the list lacks. */
  const levelOf = (spell: string) => {
    const at = listLevels.find((l) => Array.isArray(l.spells) && l.spells.includes(spell))?.level;
    return typeof at === 'number' ? at : 1;
  };
  /** The table a row opens, when this device can read it and it has rows. */
  const opens = (id: string | null) => {
    const found = id ? find(id) : undefined;
    return found && Array.isArray(found.data.rows) && found.data.rows.some(isRecord) ? found : null;
  };
  const tables: Record<string, LevelRollTable> = {};
  const add = (id: string) => {
    const found = find(id);
    if (!found || tables[id]) return;
    const read = readTable(id, found.name, found.data);
    const rows = (Array.isArray(found.data.rows) ? found.data.rows.filter(isRecord) : []).map((raw, at): LevelRollRow => {
      const row = readRow(raw);
      const spells = (Array.isArray(raw.spells) ? raw.spells.map(String).filter((s) => s.trim()) : []).map((s) => spellChoice(s, levelOf(s), setting.spells, keys, level, list ?? null));
      const linked = text(raw.tableId);
      const named = spells.length > 0 ? null : linked ? known(linked) : read && row ? rowLeadsTo(read, row, null, known) : null;
      const second = opens(named);
      const next = second ? named : null;
      const range = rowRange(raw);
      return { key: range || String(at + 1), range, result: text(raw.result) || (second?.name ?? ''), spells, yours: spells.length > 0 && spells.every((s) => held.includes(s.id)), next, lacks: spells.some((s) => !s.entry) ? 'spell' : (linked || named) && !next && spells.length === 0 ? 'table' : null };
    });
    tables[id] = { id, name: found.name, die: text(found.data.die), column: resultColumn(found.data.columns), note: text(found.data.note), rows };
    for (const row of rows) if (row.next) add(row.next);
  };
  add(wanted);
  return tables[wanted]!.rows.length > 0 ? { name: list?.name.trim() || tables[wanted]!.name, one: oneWord(list), first: wanted, tables, keys } : null;
}

/** The words a growth's row puts on the sheet, as the character's details keep them (`cleanDetails`: 200 letters at most). */
const growthWords = (row: { text: string }): string => row.text.trim().slice(0, 200).trim();

/** The roll of a kindred's growth on its one table (#2569, part 2): each row gives its words. `held`: the growths on the sheet. */
export function growthPlan(table: CreationTable, name: string, held: readonly string[]): LevelRollPlan {
  const rows = table.rows.map((row): LevelRollRow => {
    const result = growthWords(row);
    return { key: rangeOf(row), range: rangeOf(row), result, spells: [], yours: held.includes(result), next: null, lacks: null };
  });
  return { name, one: null, first: table.id, tables: { [table.id]: { id: table.id, name: table.name, die: table.die, column: resultColumn(table.columns), note: table.description, rows } }, keys: [] };
}

/** The step that marks a growth already chosen, so its pop-up opens on it; none when its table no longer has it. */
export function growthSteps(plan: LevelRollPlan, words: string | undefined): LevelRollStep[] {
  const row = plan.tables[plan.first]?.rows.find((r) => r.result === words);
  return row ? [{ table: plan.first, row: row.key }] : [];
}

/** The roll so far: the tables on show, each with the row tapped in it, and what it came to. */
export interface LevelRolled {
  shown: { table: LevelRollTable; row: LevelRollRow | null }[];
  /** The last row tapped leads nowhere: the roll is made, a miss included. */
  done: boolean;
  /** The spells it gave; none on a miss. */
  spells: string[];
  /** What it came to, in words: the spells' names, else the last row's own words. */
  words: string;
  /** The words of the row before it ("One bright sign"); '' with one table. */
  before: string;
}

export const rowWords = (row: LevelRollRow): string => row.result || row.spells.map((s) => s.name).join(', ');

export function levelRolled(plan: LevelRollPlan, steps: readonly LevelRollStep[]): LevelRolled {
  const shown: LevelRolled['shown'] = [];
  let id: string | null = plan.first;
  while (id && plan.tables[id] && shown.length < MOST_TABLES) {
    const table: LevelRollTable = plan.tables[id]!;
    const step = steps[shown.length];
    const row: LevelRollRow | null = step?.table === id ? (table.rows.find((r) => r.key === step.row && !r.lacks) ?? null) : null;
    shown.push({ table, row });
    id = row?.next ?? null;
  }
  const last = shown.at(-1)?.row ?? null;
  const spells = last?.spells ?? [];
  const before = shown.at(-2)?.row;
  return { shown, done: !!last, spells: spells.map((s) => s.id), words: last ? spells.map((s) => s.name).join(', ') || rowWords(last) : '', before: before ? rowWords(before) : '' };
}

/** A row tapped: the rows before it stay, those after it go (another result opens another table). */
export function tapLevelRoll(plan: LevelRollPlan, steps: readonly LevelRollStep[], table: string, row: LevelRollRow): LevelRollStep[] | { problem: string } {
  if (row.lacks) return { problem: `${rowWords(row) || 'That result'} isn't among your setting's ${row.lacks === 'spell' ? 'spells' : 'tables'}. Ask your GM.` };
  const at = levelRolled(plan, steps).shown.findIndex((s) => s.table.id === table);
  return at < 0 ? [...steps] : [...steps.slice(0, at), { table, row: row.key }];
}
