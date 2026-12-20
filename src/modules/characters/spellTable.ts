// The spell table (loop 9a, RC-4 #982; specs/magic-tab-read-and-cast.md, The readers: the spell table; mt-9; page 84,
// 84-H1). Pure: every attached pack's spell lists and spells as one book table's rows, one row a spell on a list (a
// spell on two lists is two rows), at its level on that list, with the spell's own pack; the filters' choices from the
// rows; "in your book" from the built `spellBookOf`, "in memory" from the ready spells. No words: the sheet holds them.
import { classSpellList, durationWords, forClass, type SpellEntry } from './firstSpells.ts';

const text = (value: unknown) => (typeof value === 'string' ? value.trim() : typeof value === 'number' ? String(value) : '');

/** One row: a spell on a list, at its level there. */
export interface SpellTableRow {
  /** Unique in the table: "<list id>|<level>|<spell id>". */
  key: string;
  listId: string;
  spell: string;
  name: string;
  level: number;
  /** The spell's own pack (an add-on's spell on the setting's list names the add-on). */
  pack: { id: string; name: string };
  /** Read for the row's list where the spell's field differs by list (07). */
  range: string;
  duration: string;
  inBook: boolean;
  /** How many times it is ready today: 0 when not. */
  inMemory: number;
}

export interface SpellTable {
  rows: SpellTableRow[];
  /** The lists with at least one row, in the packs' order: the list filter's choices. */
  lists: { id: string; name: string; entry: SpellEntry }[];
}

export interface SpellTableInput {
  /** The attached packs' spell lists and spells in play (the setting's, after stacking and the option gate). */
  lists: readonly SpellEntry[];
  spells: readonly SpellEntry[];
  /** Each attached pack's name as a row shows it (its short name). */
  packs: readonly { packId: string; name: string }[];
  /** The spell book's ids (`spellBookOf`). */
  book: readonly string[];
  /** The ready spells' counts by id (`inMemoryOf`). */
  inMemory: ReadonlyMap<string, number>;
  /** The caster's level, for a duration written as a formula. */
  atLevel: number;
}

/** The ready spells counted by id (the Magic tab's rows: each its spell and how many times it is ready). */
export function inMemoryOf(ready: readonly { spell: string; times: number }[]): Map<string, number> {
  const out = new Map<string, number>();
  for (const r of ready) out.set(r.spell, (out.get(r.spell) ?? 0) + r.times);
  return out;
}

/** Every spell on every list as rows, each list in its own order, level by level; an id no spell has is left out. */
export function spellTable({ lists, spells, packs, book, inMemory, atLevel }: SpellTableInput): SpellTable {
  const byId = new Map(spells.map((s) => [s.packEntryId, s]));
  const packName = new Map(packs.map((p) => [p.packId, p.name]));
  const inBook = new Set(book);
  const rows: SpellTableRow[] = [];
  const used: SpellTable['lists'] = [];
  for (const list of lists) {
    const levels = [...classSpellList('', list.packEntryId, lists, spells)].sort(([a], [b]) => a - b);
    const keys = [list.packEntryId];
    const before = rows.length;
    for (const [level, ids] of levels) {
      for (const id of ids) {
        const entry = byId.get(id);
        if (!entry) continue;
        const packId = entry.packId ?? '';
        rows.push({
          key: `${list.packEntryId}|${level}|${id}`,
          listId: list.packEntryId,
          spell: id,
          name: entry.name,
          level,
          pack: { id: packId, name: packName.get(packId) ?? '' },
          range: text(forClass(entry.data.range, keys)),
          duration: durationWords(forClass(entry.data.duration, keys), atLevel),
          inBook: inBook.has(id),
          inMemory: inMemory.get(id) ?? 0,
        });
      }
    }
    if (rows.length > before) used.push({ id: list.packEntryId, name: list.name, entry: list });
  }
  return { rows, lists: used };
}

/** The filters as chosen: a list (always one), a level and a pack (null: all), and a name typed in part. */
export interface SpellTableFilter {
  list: string;
  level: number | null;
  pack: string | null;
  find: string;
}

/** The filters' choices from the rows: the chosen list's levels (on the chosen pack) and its packs. */
export function spellTableChoices(rows: readonly SpellTableRow[], filter: SpellTableFilter): { levels: number[]; packs: { id: string; name: string }[] } {
  const onList = rows.filter((r) => r.listId === filter.list);
  const levels = [...new Set(onList.filter((r) => filter.pack === null || r.pack.id === filter.pack).map((r) => r.level))].sort((a, b) => a - b);
  const packs = [...new Map(onList.map((r) => [r.pack.id, r.pack])).values()];
  return { levels, packs };
}

/** The rows the filters leave, in the table's order. */
export function filterSpellTable(rows: readonly SpellTableRow[], filter: SpellTableFilter): SpellTableRow[] {
  const find = filter.find.trim().toLocaleLowerCase();
  return rows.filter(
    (r) => r.listId === filter.list && (filter.level === null || r.level === filter.level) && (filter.pack === null || r.pack.id === filter.pack) && (!find || r.name.toLocaleLowerCase().includes(find)),
  );
}

/**
 * The lists a character casts from (F-045; 84-R4): its class's list first, then each other list it holds a spell from
 * (in its book, or ready today, a known cantrip with them), in the packs' order. Only lists the table has; empty when the
 * character has none, and Spell lists then shows every list.
 */
export function ownSpellLists(table: SpellTable, classList: string | null): string[] {
  const held = new Set(table.rows.filter((r) => r.inBook || r.inMemory > 0).map((r) => r.listId));
  const ids = table.lists.map((l) => l.id);
  const first = classList && ids.includes(classList) ? [classList] : [];
  return [...first, ...ids.filter((id) => id !== classList && held.has(id))];
}
