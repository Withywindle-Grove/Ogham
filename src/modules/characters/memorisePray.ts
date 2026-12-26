// Memorise and Pray as data (docs/specs/magic-tab.md, MGT8; page 104, 104-C1 to C5; first built in loop 9b, MP-2 #990).
// Pure, built on Prepare's `prepareView` (still the source of rows and counts), the class readers of magicTabView.ts
// (`reverseAtOf`, `spellReverse`), the caster's books (spellBook.ts) and the patron's standing (patronStanding.ts),
// never a second copy of them. The pop-up (`SpellLevelsSheet`) and the patron's pages draw these.
//   standingView      the patron's standing, its penalty in words (104-F3, Pray's disfavour Notice)
//   standingCut       the spell levels the penalty cuts, for the sheet and the rest (`afterRest`'s limits)
//   lostBooksOf       which spells are out of reach with a lost or destroyed book, and whether every book is
//   spellSheetView    Memorise's or Pray's levels after the penalty, each row's way and why its plus is refused
import type { LevelCut } from './afterRest.ts';
import { reverseAtOf, spellReverse } from './magicTabView.ts';
import { prepareView, type PrepareLevel, type PrepareStep } from './magicView.ts';
import type { PatronStanding } from './patronStanding.ts';
import type { CharacterPlay } from './playState.ts';
import { spellIdNow, type CantripGroup } from './firstSpells.ts';
import { booksOf, spellsAtHand, spellsKnown } from './spellBook.ts';

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value);

// ---------------------------------------------------------------------------------------------------------------
// The patron's standing (mt-26, mt-29, mt-31 to mt-34; spec, The standing's view)

/** The standing as the pop-ups and Pray read it. */
export interface StandingView {
  favoured: boolean;
  /** The campaign clock's seconds when favoured last changed; null when never set. */
  since: number | null;
  /**
   * The penalty, a sentence each, while disfavoured ("−1 to attack.", "Level 2 spells are withheld.",
   * "Level 1: 1 a day.", then the GM's other words); none in favour (turning favoured on clears them; a row stored favoured with words keeps them unseen, mt-34).
   */
  penalty: string[];
  /** The GM's words, each only when written and only while disfavoured (story 34). */
  why: string | null;
  atone: string | null;
}

/** One cut level in words: "Level 2 spells are withheld." (0), "Level 1: 1 a day." (104-F3). */
const cutWords = (c: LevelCut) => (c.count === 0 ? `Level ${c.level} spells are withheld.` : `Level ${c.level}: ${c.count} a day.`);

/** The standing as read (MP-1's `readStanding`), with its penalty in words; in favour, nothing but that. */
export function standingView(standing: PatronStanding): StandingView {
  if (standing.favoured) return { favoured: true, since: standing.since, penalty: [], why: null, atone: null };
  const penalty = [
    ...(standing.rolls !== null && standing.rolls > 0 ? [`−${standing.rolls} to attack.`] : []),
    ...[...standing.spellsADay].sort((a, b) => a.level - b.level).map(cutWords),
    ...(standing.other ? [standing.other] : []),
  ];
  return { favoured: false, since: standing.since, penalty, why: standing.why, atone: standing.atone };
}

/** The spell levels the standing cuts: its spells a day while disfavoured; none in favour or with no standing. */
export function standingCut(standing: PatronStanding | null | undefined): LevelCut[] {
  return standing && !standing.favoured ? standing.spellsADay.map((c) => ({ level: c.level, count: c.count })) : [];
}

// ---------------------------------------------------------------------------------------------------------------
// Memorise and Pray (mgt-7, mgt-8, mgt-9; mt-28, mt-34)

/** Why + on a row answers with a pop-up rather than adding (never a disabled button): the level is full, the class forbids a second copy, or the level is withheld. */
export type AddRefusal = 'full' | 'duplicate' | 'withheld';

/** One spell's row on Memorise or Pray: Prepare's stepper, with its way and why + may refuse. */
export interface SpellSheetStep extends Omit<PrepareStep, 'folded'> {
  /**
   * A reversible spell whose way is chosen here (`reverseAt: "memorise"`): its reversed name ('' where the pack writes
   * none), for the row's two-way choice. Null otherwise.
   */
  way: { reversedName: string } | null;
  /** A reversible spell whose way is chosen at the cast ("⇄ reversible, chosen at the cast"; no switch). */
  atCast: boolean;
  /** Why + answers with a pop-up, or null when it adds. */
  refusal: AddRefusal | null;
}

/** One level's tile and its rows: Prepare's level, with the count after the penalty. */
export interface SpellSheetLevel extends Omit<PrepareLevel, 'steps' | 'folded'> {
  /** The penalty withholds the level: its rows greyed, + refused, and what was chosen there not counted. */
  withheld: boolean;
  /** By name, so a spell keeps its place as it is chosen (104-C4, C5). */
  steps: SpellSheetStep[];
}

export interface SpellSheetView {
  /** The patron's standing while disfavoured (Pray opens with it); null in favour or with none. */
  standing: StandingView | null;
  /** Each level the caster can cast, lowest first, withheld levels included. */
  levels: SpellSheetLevel[];
}

export interface SpellSheetInput {
  /** The class's data (its `spellcasting`), or null. */
  klass: Record<string, unknown> | null;
  play: Pick<CharacterPlay, 'prepared' | 'chosen'>;
  /** The character's slots a level (`slotsOf`). */
  slots: readonly number[];
  /** The spells offered at each level (`prepareSource`'s `candidates`: the books at hand, or the list with swaps). */
  candidates: ReadonlyMap<number, readonly string[]>;
  packSpells?: ReadonlySet<string>;
  cantrips?: CantripGroup | null;
  /** Whether a spell is out of reach with a lost book (`lostBooksOf`): not listed, and one still chosen takes no place. */
  lost?: (spell: string) => boolean;
  /** A spell's name on its row, by which a level's rows stand in order. */
  nameOf: (spell: string, level: number) => string;
  /** A spell's pack data by id, or null when its pack is gone. */
  spellData: (spell: string) => Record<string, unknown> | null;
  /** The class's and list's ids, for a spell field that differs by class (`forClass`). */
  classKeys: readonly string[];
  /** The patron's standing (`readStanding`), for a divine caster; left out, none. */
  standing?: PatronStanding | null;
}

/**
 * A book caster's lost books. `every`: all of them are lost or destroyed (false with no book). `lost`: whether a spell is out
 * of reach with them: it stands in no book at hand, or `every` is true. A spell that no book holds is not lost while a
 * book is at hand: the GM took it out. A spell is known by the id it has now in the setting's `spells`, so one that was
 * renamed after it was written in a book is the same spell (#365).
 */
export function lostBooksOf(books: unknown, spells: Parameters<typeof spellIdNow>[0]): { every: boolean; lost: (spell: string) => boolean } {
  const now = (spell: string) => spellIdNow(spells, spell);
  const atHand = new Set(spellsAtHand(books).map(now));
  const gone = new Set(spellsKnown(books).map(now).filter((spell) => !atHand.has(spell)));
  const all = booksOf(books);
  const every = all.length > 0 && all.every((book) => book.state !== null);
  return { every, lost: (spell) => every || gone.has(now(spell)) };
}

/**
 * Memorise's or Pray's facts. Rows and counts are `prepareView`'s; on them, the penalty lowers or withholds a level (its
 * count `min(normal, the penalty's)`), the class's `duplicates: false` refuses a second copy, and each reversible row
 * says when its way is chosen.
 */
export function spellSheetView(input: SpellSheetInput): SpellSheetView {
  const casting = isRecord(input.klass?.spellcasting) ? input.klass.spellcasting : {};
  const duplicates = casting.duplicates !== false;
  const countAt = new Map(standingCut(input.standing).map((c) => [c.level, c.count]));
  const reverseAt = reverseAtOf(input.klass);
  // Out of the caster's reach until the book is found or the caster atones: it takes no place, and shows no count.
  const kept = (list: CharacterPlay['prepared']) => list.filter((p) => !input.lost?.(p.spell) && countAt.get(p.level) !== 0);
  const play = { prepared: kept(input.play.prepared), chosen: input.play.chosen && kept(input.play.chosen) };
  const base = prepareView(play, input.slots, input.candidates, input.packSpells, { cantrips: input.cantrips ?? null });

  const levels = base.levels.map((l): SpellSheetLevel => {
    const slots = Math.min(l.slots, Math.max(0, countAt.get(l.level) ?? l.slots));
    const withheld = slots === 0;
    const full = l.chosen >= slots;
    const steps = l.steps.map((st): SpellSheetStep => {
      const reverse = spellReverse(input.spellData(st.spell), input.classKeys, reverseAt);
      const refusal: AddRefusal | null = withheld ? 'withheld' : full ? 'full' : !duplicates && st.count > 0 ? 'duplicate' : null;
      return { ...st, mayAdd: refusal === null, refusal, way: reverse?.at === 'memorise' ? { reversedName: reverse.name } : null, atCast: reverse?.at === 'cast' };
    });
    steps.sort((a, b) => input.nameOf(a.spell, l.level).localeCompare(input.nameOf(b.spell, l.level)));
    return { ...l, slots, withheld, full, empty: withheld ? 0 : Math.max(0, slots - l.chosen), steps };
  });

  return { standing: input.standing && !input.standing.favoured ? standingView(input.standing) : null, levels };
}
