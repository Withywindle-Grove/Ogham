// The powers a kindred gives (07 `races[].firstSpells`, cs-2): picked or rolled at creation beside the class's own, and
// kept in the same book. The Magic tab lists them after everything of the class, to read. Pure.
import { plainTrimmed } from '../library/linkMarks.ts';
import { limitWordsOf } from '../library/magicTabFields.ts';
import { entriesInPlay } from '../library/optionGate.ts';
import { entryByRef } from '../library/stack.ts';
import { classSpellList, firstSpellsPlan, forClass, rollRows, type FirstSpellsPlan } from './firstSpells.ts';
import { levelNameOf } from './levelNames.ts';
import type { MagicTabLevel } from './magicView.ts';
import type { PowersFrom } from './powers.ts';

/** A power that the kindred gave (`kindredPowersOf`): its list and level there, and its limit in the book's words ('' without). */
export interface KindredPower {
  spell: string;
  level: number;
  list: string;
  words: string;
}

/** What the kindred gives a character: the powers it holds, or the pick it still owes. */
export interface KindredMagic {
  held: KindredPower[];
  /** The kindred's part of the creation step while the book holds none of it; null when nothing is owed, or its table can't be read. */
  owed: { plan: FirstSpellsPlan; one: string } | null;
}

const NONE: KindredMagic = { held: [], owed: null };

/**
 * The kindred's powers in the character's `book`, in its order. `race` is the race as the character plays it
 * (`raceDataAsPlayed`: a kindred-class's own kindred gives nothing).
 */
export function kindredMagicOf(from: PowersFrom & { race: Record<string, unknown> | null }, book: readonly string[]): KindredMagic {
  const { race, all, level, choices } = from;
  if (!race || !race.firstSpells) return NONE;
  // As creation reads them: a list or a table that an option switches off is not there.
  const inPlay = entriesInPlay(all);
  const lists = inPlay.filter((e) => e.kind === 'spellList');
  const spells = all.filter((e) => e.kind === 'spell');
  // The creation step's own reader, for a class with nothing of its own: the kindred's groups alone.
  const plan = firstSpellsPlan({ packEntryId: '', name: '', data: {} }, level, { spells, lists, tables: inPlay.filter((e) => e.kind === 'table'), choices }, { packEntryId: '', name: '', data: race });
  if (!plan) return NONE;
  const idNow = (id: string) => entryByRef(all, 'spell', id)?.packEntryId ?? id;
  const rows = rollRows(plan);
  const given = new Set([...plan.kindredGiven, ...rows.flatMap((r) => r.spells)].map((s) => idNow(s.id)));
  const mine = book.filter((id) => given.has(idNow(id)));
  const listOf = (id: string) => {
    for (const list of lists) for (const [at, ids] of classSpellList('', list.packEntryId, lists, spells)) if (ids.includes(idNow(id))) return { list, at };
    return null;
  };
  const held = mine.map((id): KindredPower => {
    const on = listOf(id);
    const list = on?.list.packEntryId ?? '';
    return { spell: id, level: on?.at ?? 1, list, words: limitWordsOf(forClass(entryByRef(all, 'spell', id)?.data.usage, [list])) };
  });
  // Owed only where the pick can be made here, and where each row gives a power: a row that gives none would ask for ever.
  const canPick = given.size > 0 && plan.rolls.every((g) => !g.unreadable) && rows.every((r) => r.spells.length > 0);
  if (mine.length > 0 || !canPick) return { held, owed: null };
  const on = listOf([...given][0]!);
  return { held, owed: { plan, one: (on && levelNameOf(on.list, on.at)?.one) || plainTrimmed(on?.list.name) || 'power' } };
}

/**
 * The class's levels, then each power of the kindred on its own: to read, with nothing to count and no Use. One that the
 * class's rows show already (a power of its own, a rune, a spell prepared today) is not listed twice.
 */
export function withKindred(levels: readonly MagicTabLevel[], held: readonly KindredPower[] = [], packSpells?: ReadonlySet<string>): MagicTabLevel[] {
  const shown = new Set(levels.flatMap((l) => l.rows.map((r) => r.spell)));
  const own = held.filter((k) => !shown.has(k.spell)).map(
    ({ spell, level, list, words }): MagicTabLevel => ({
      level,
      slots: 0,
      group: 'always',
      rows: [{ spell, level, inPack: packSpells?.has(spell) ?? true, times: 1, cast: 0, left: 1, dots: [], offersCast: false, spent: false, power: { per: null, ...(words ? { words } : {}), rune: true, list } }],
    }),
  );
  return [...levels, ...own];
}
