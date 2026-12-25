// Memorise and Pray as data (loop 9b, MP-2 #990; docs/specs/magic-tab-memorise-and-pray.md, The readers; page 84,
// 84-C1, 84-C2, 84-D1, 84-D2). Pure, built on Prepare's `prepareView` (still the source of rows and counts), the
// class readers of magicTabView.ts (`restSheetOf`, `recoverOf`, `reverseAtOf`, `spellReverse`) and the patron's standing
// (patronStanding.ts), never a second copy of them. The sheets (MP-3, MP-4) and the pop-ups (MP-5, MP-6) draw these.
//   standingView      the patron's standing, its penalty in words (84-N1, Pray's disfavour Notice)
//   standingCut       the spell levels the penalty cuts, for the sheet and the rest (`afterRest`'s limits)
//   spellSheetView    Memorise's or Pray's facts: the rule, the book at hand, each level after the penalty, each row's way
import { stillInMemory, type LevelCut } from './magicState.ts';
import { recoverOf, restSheetOf, reverseAtOf, spellReverse, type RecoverKind } from './magicTabView.ts';
import { countSpells, prepareView, type PrepareLevel, type PrepareStep, type PrepareView, type SpellCount } from './magicView.ts';
import type { PatronStanding } from './patronStanding.ts';
import { preparedProblem, type CharacterPlay, type GroupRoom, type PreparedSpell } from './playState.ts';
import type { CantripGroup } from './firstSpells.ts';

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
// Memorise and Pray (mt-5, mt-18, mt-28, mt-34, mt-38)

/** Why + on a row answers with a pop-up rather than adding (never a disabled button): the level is full, the class forbids a second copy, or the level is withheld. */
export type AddRefusal = 'full' | 'duplicate' | 'withheld';

/** One spell's row on Memorise or Pray: Prepare's stepper, with its way and why + may refuse. */
export interface SpellSheetStep extends PrepareStep {
  /**
   * A reversible spell whose way is chosen here (`reverseAt: "memorise"`, 84-C1): its reversed name ('' where the pack
   * writes none), for the row's two-way choice. Null otherwise.
   */
  way: { reversedName: string } | null;
  /** A reversible spell whose way is chosen at the cast (84-D1: "⇄ reversible, chosen at the cast"; no switch). */
  atCast: boolean;
  /** Why + answers with a pop-up, or null when it adds. */
  refusal: AddRefusal | null;
}

/** One level of the sheet: Prepare's level, with the count after the penalty. */
export interface SpellSheetLevel extends Omit<PrepareLevel, 'steps'> {
  /** The level's spells a day without the penalty ("normally 2 a day"); `slots` is the count after it. */
  normal: number;
  /** The penalty lowers the level (to `slots`, 1 or more). */
  reduced: boolean;
  /** The penalty withholds the level (84-D2, "Level 2 · withheld"): its rows greyed, + refused. */
  withheld: boolean;
  steps: SpellSheetStep[];
}

export interface SpellSheetView {
  /** Which sheet: Memorise (arcane) or Pray (divine), as Next rest's button (`restSheetOf`). */
  sheet: 'memorise' | 'pray';
  /**
   * The rule's parts for the top Notice: the kind of recovery (`spellcasting.recover`; null where the pack writes none)
   * and whether only the book's spells are offered (a book caster: "Only spells in the book you have with you"). The
   * rest's time is not here: the pack format has no field for it yet (owed from 9a's sitting C).
   */
  rule: { recover: RecoverKind | null; bookOnly: boolean };
  /** Whether the book is with the caster (84-C2). Until loop 9c, the one book always is. Always true for Pray. */
  bookAtHand: boolean;
  /** With no book at hand: the spells still in memory, kept until cast (84-C2); else empty. */
  keeps: SpellCount[];
  /** Whether the class lets a spell be chosen twice (`spellcasting.duplicates`, default true). */
  duplicates: boolean;
  /** The patron's standing while disfavoured (Pray opens with it, 84-D2); null in favour or with none. */
  standing: StandingView | null;
  /** Each level, lowest first, withheld levels included; none with no book at hand. */
  levels: SpellSheetLevel[];
  /** Empty slots across every level that isn't withheld (the foot). */
  empty: number;
  chosenForRest: SpellCount[];
  chosenIsNew: boolean;
  readyToday: SpellCount[];
  chosenDiffers: boolean;
  /** Same as today (mm-4): what it would choose, and whether it fits the slots after the penalty and the duplicates rule. */
  sameAsToday: PrepareView['sameAsYesterday'];
}

export interface SpellSheetInput {
  /** The class's data (its `spellcasting`), or null. */
  klass: Record<string, unknown> | null;
  play: Pick<CharacterPlay, 'prepared' | 'chosen' | 'spellsCast'>;
  /** The character's slots a level (`slotsOf`). */
  slots: readonly number[];
  /** The spells offered at each level, in order (`prepareSource`'s `candidates`: the book, or the list with swaps). */
  candidates: ReadonlyMap<number, readonly string[]>;
  packSpells?: ReadonlySet<string>;
  /** The candidates are the whole class list (`prepareSource`'s `wholeList`). */
  wholeList?: boolean;
  cantrips?: CantripGroup | null;
  /** A spell's pack data by id, or null when its pack is gone. */
  spellData: (spell: string) => Record<string, unknown> | null;
  /** The class's and list's ids, for a spell field that differs by class (`forClass`). */
  classKeys: readonly string[];
  /** False when no book is with an arcane caster (loop 9c's book state); left out, the one book is at hand. */
  bookAtHand?: boolean;
  /** The patron's standing (`readStanding`), for a divine caster; left out, none. */
  standing?: PatronStanding | null;
}

/** A list with no spell twice at one level (both ways together), as a class with `duplicates: false` asks. */
const hasDuplicate = (list: readonly PreparedSpell[]) => new Set(list.map((p) => `${p.level}:${p.spell}`)).size < list.length;

/**
 * Memorise's or Pray's facts (spec, The readers). Rows and counts are `prepareView`'s; on them, the penalty lowers or
 * withholds a level (its count `min(normal, the penalty's)`), the class's `duplicates: false` refuses a second copy,
 * and each reversible row says when its way is chosen. With no book at hand (Memorise only) there are no rows: the
 * spells still in memory stay (`keeps`).
 */
export function spellSheetView(input: SpellSheetInput): SpellSheetView {
  const casting = isRecord(input.klass?.spellcasting) ? input.klass.spellcasting : {};
  const sheet = restSheetOf(input.klass);
  const duplicates = casting.duplicates !== false;
  const bookAtHand = sheet === 'pray' || input.bookAtHand !== false;
  const cut = standingCut(input.standing);
  const countAt = new Map(cut.map((c) => [c.level, c.count]));
  const reverseAt = reverseAtOf(input.klass);
  const room: GroupRoom | null = input.cantrips?.ready === 'prepared' ? { level: input.cantrips.level, size: input.cantrips.size } : null;
  const base = prepareView(input.play, input.slots, bookAtHand ? input.candidates : new Map(), input.packSpells, { wholeList: input.wholeList ?? false, cantrips: input.cantrips ?? null });

  const levels = bookAtHand
    ? base.levels.map((l): SpellSheetLevel => {
        const normal = l.slots;
        const slots = Math.min(normal, Math.max(0, countAt.get(l.level) ?? normal));
        const withheld = slots === 0;
        const full = l.chosen >= slots;
        const steps = l.steps.map((st): SpellSheetStep => {
          const reverse = spellReverse(input.spellData(st.spell), input.classKeys, reverseAt);
          const refusal: AddRefusal | null = withheld ? 'withheld' : full ? 'full' : !duplicates && st.count > 0 ? 'duplicate' : null;
          return { ...st, mayAdd: refusal === null, refusal, way: reverse?.at === 'memorise' ? { reversedName: reverse.name } : null, atCast: reverse?.at === 'cast' };
        });
        return { ...l, normal, slots, reduced: !withheld && slots < normal, withheld, full, empty: withheld ? 0 : Math.max(0, slots - l.chosen), steps };
      })
    : [];

  // Same as today fits the slots after the penalty (a withheld level has none), and the duplicates rule.
  const cutSlots = input.slots.map((n, i) => Math.min(n, Math.max(0, countAt.get(i + 1) ?? n)));
  const fits = preparedProblem(input.play.prepared, cutSlots, room) === null && (duplicates || !hasDuplicate(input.play.prepared));
  return {
    sheet,
    rule: { recover: recoverOf(input.klass), bookOnly: sheet === 'memorise' && casting.type === 'book' },
    bookAtHand,
    keeps: bookAtHand ? [] : countSpells(stillInMemory(input.play)),
    duplicates,
    standing: input.standing && !input.standing.favoured ? standingView(input.standing) : null,
    levels,
    empty: levels.reduce((sum, l) => sum + l.empty, 0),
    chosenForRest: base.chosenForRest,
    chosenIsNew: base.chosenIsNew,
    readyToday: base.readyToday,
    chosenDiffers: base.chosenDiffers,
    sameAsToday: { ...base.sameAsYesterday, fits },
  };
}

