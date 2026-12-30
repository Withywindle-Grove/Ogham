// The spell lists a character may use (specs/magic-tab.md, MGT13; mgt-45; page 104, 104-G3): each list with its spells
// by level, and which lists are the character's own. Pure, with no words: a spell's name and facts are read by the
// screen for the row's list (`spellFacts`, #1503).
import { classSpellList, type SpellEntry } from './firstSpells.ts';

export interface SpellListByLevel {
  id: string;
  name: string;
  entry: SpellEntry;
  /** From the lowest level up; each level's spells by id, in the list's own order. */
  levels: { level: number; spells: string[] }[];
}

/** Every list with at least one spell, in the packs' order. A spell no pack has is left out: there is nothing to open. */
export function spellListsByLevel(lists: readonly SpellEntry[], spells: readonly SpellEntry[]): SpellListByLevel[] {
  const known = new Set(spells.map((s) => s.packEntryId));
  return lists.flatMap((entry) => {
    const levels = [...classSpellList('', entry.packEntryId, lists, spells)]
      .sort(([a], [b]) => a - b)
      .map(([level, ids]) => ({ level, spells: [...new Set(ids)].filter((id) => known.has(id)) }))
      .filter((l) => l.spells.length > 0);
    return levels.length > 0 ? [{ id: entry.packEntryId, name: entry.name, entry, levels }] : [];
  });
}

/**
 * The lists this character may use: the lists it casts from (its class's, `castsFrom`) first, then each other list that
 * alone explains a spell it holds (in its book, or ready today), in the packs' order. A held spell that a list already
 * taken has explains nothing: a mage whose spell is also on the priests' list does not get the priests' list.
 */
export function ownSpellLists(lists: readonly SpellListByLevel[], castsFrom: readonly string[], held: Iterable<string>): SpellListByLevel[] {
  const own = castsFrom.flatMap((id) => lists.find((l) => l.id === id) ?? []);
  const on = (list: SpellListByLevel, spell: string) => list.levels.some((l) => l.spells.includes(spell));
  const unexplained = [...held].filter((spell) => !own.some((list) => on(list, spell)));
  return [...own, ...lists.filter((list) => !own.includes(list) && unexplained.some((spell) => on(list, spell)))];
}
