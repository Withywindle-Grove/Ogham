// A class with powers and no spell slots (specs/magic-tab.md, MGT6, #1998; mgt-66; page 104, frames 104-A8 and
// 104-Q17): its powers are its picks of `spellcasting.known` and those it gets at creation (`firstSpells`,
// #2332), always ready, each with the limit its pack gives. Pure.
//   powersGroupOf  the class's powers at a level, or null: whether such a character has the Magic tab
//   powersOf       the powers a character holds, as the Magic tab lists them, each with its limit; with them the runes
//                  it holds of the class's second list (`spellcasting.runesListId`, #2521)
//   spentPowers    the powers used today, as the night's rest gives them back
import { castKey } from './magicState.ts';
import { cantripGroupOf, classSpellList, forClass, hasFirstSpells, type CantripGroup, type SpellEntry } from './firstSpells.ts';
import type { TabCantrips, UsesPower } from './magicView.ts';
import type { CharacterPlay } from './playState.ts';
import { plainTrimmed } from '../library/linkMarks.ts';
import { limitWordsOf, powerLimitOf, powerStarted, type PowerLimit } from '../library/magicTabFields.ts';
import { isPowersClass, knownListId } from '../library/minorCaster.ts';
import { entriesInPlay } from '../library/optionGate.ts';
import { entryByRef } from '../library/stack.ts';

type Klass = Record<string, unknown> | null;
type Choices = Readonly<Record<string, string>>;

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value);

/**
 * The powers of a class with no spell slots at `level`: null for a class with slots, one with minor spells only (pp-13),
 * one whose picks are prepared each day, and before the level at which it has its first power. Its first power is its
 * first pick (`known.byLevel`), or one from creation (`firstSpells`; #2332), with no pick yet: `size` is then 0. Also
 * before the first pick for a character that holds a rune (`holdsRune`, `holdsRunes`; #2521): its first power is then a rune.
 */
export function powersGroupOf(klass: Klass, level: number, choices: Choices, holdsRune = false): CantripGroup | null {
  if (!klass || !isPowersClass(klass) || !isRecord(klass.spellcasting)) return null;
  const from = klass.spellcasting.fromLevel;
  const group = typeof from === 'number' && from > level ? null : cantripGroupOf(klass.spellcasting, level, choices);
  return group?.ready === 'always' && (group.size > 0 || hasFirstSpells(klass.spellcasting) || holdsRune) ? group : null;
}

/** Who holds the powers, and the setting they are read from. */
export interface PowersFrom {
  klass: Klass;
  classRef: string | null;
  level: number;
  choices: Choices;
  all: readonly (SpellEntry & { kind: string })[];
}

/** The class's keys, for a field that differs by class or list. */
const keysOf = (klass: Klass, classRef: string | null) => [classRef ?? '', knownListId(klass?.spellcasting)].filter(Boolean);

/** A power's own `usage`, as the class reads it. */
const usageOf = ({ klass, classRef, all }: PowersFrom, spell: string): unknown => forClass(entryByRef(all, 'spell', spell)?.data.usage, keysOf(klass, classRef));

/** A power's limit at the level; null: none. */
const limitOf = (from: PowersFrom, spell: string): PowerLimit | null =>
  powerLimitOf({ usage: usageOf(from, spell) }, isRecord(from.klass?.spellcasting) ? from.klass.spellcasting.known : null, from.level);

/** The class's list of runes (07 `spellcasting.runesListId`), one id; '' with none. */
export const runesListIdOf = (casting: unknown): string => (isRecord(casting) ? plainTrimmed(casting.runesListId) : '');

const idNow = ({ all }: PowersFrom, id: string) => entryByRef(all, 'spell', id)?.packEntryId ?? id;

/** The spells of one list by level; `classRef` for the class's own, whose spells may name the class. */
const listOf = ({ all }: PowersFrom, listId: string, classRef = '') => classSpellList(classRef, listId, all.filter((e) => e.kind === 'spellList'), entriesInPlay(all.filter((e) => e.kind === 'spell')));

/** The ids of the class's own powers: its list at the group's level. */
const ownPowers = (from: PowersFrom, group: CantripGroup) => new Set(listOf(from, knownListId(from.klass?.spellcasting), from.classRef ?? '').get(group.level) ?? []);

/** The runes held, of every level of their list, lowest first; one that is on the class's own list too is a power of that list alone. */
function runesOf(from: PowersFrom, book: readonly string[]): { level: number; book: string[] }[] {
  const listId = runesListIdOf(from.klass?.spellcasting);
  const group = listId ? powersGroupOf(from.klass, from.level, from.choices, true) : null;
  if (!group) return [];
  const own = ownPowers(from, group);
  return [...listOf(from, listId)]
    .sort(([a], [b]) => a - b)
    .map(([level, ids]) => ({ level, book: book.filter((id) => ids.includes(idNow(from, id)) && !own.has(idNow(from, id))) }))
    .filter((r) => r.book.length > 0);
}

/** Whether the character holds a rune of its class's second list (#2521). */
export const holdsRunes = (from: PowersFrom, book: readonly string[]): boolean => runesOf(from, book).length > 0;

/** The powers of the book's picks at the class's list level, in the book's order, but one whose first use is at a later level; with them the runes held. */
export function powersOf(from: PowersFrom, book: readonly string[]): TabCantrips | null {
  const runes = runesOf(from, book);
  const group = powersGroupOf(from.klass, from.level, from.choices, runes.length > 0);
  if (!group) return null;
  const own = ownPowers(from, group);
  const held = book.filter((id) => own.has(idNow(from, id)) && powerStarted(usageOf(from, id), from.level));
  const shown = [...held, ...runes.flatMap((r) => r.book)];
  return { group, book: held, limits: new Map(held.map((id) => [id, limitOf(from, id)])), limitWords: new Map(shown.map((id) => [id, limitWordsOf(usageOf(from, id))])), runes };
}

/** The powers used today that have a limit, by their casts: what a rest gives back, each as its pack says. */
export function spentPowers(from: PowersFrom, spellsCast: CharacterPlay['spellsCast']): UsesPower[] {
  const group = powersGroupOf(from.klass, from.level, from.choices);
  if (!group) return [];
  const start = castKey(group.level, '');
  return Object.keys(spellsCast)
    .filter((key) => key.startsWith(start))
    .flatMap((key) => {
      const spell = key.slice(start.length);
      const limit = limitOf(from, spell);
      return limit ? [{ name: entryByRef(from.all, 'spell', spell)?.name ?? spell, uses: limit.times, refill: limit.per, castKey: key }] : [];
    });
}
