// What a rest makes ready, as data (December step 8, piece D; the penalty MP-2, a lost book #2204). Pure; what is stored and
// its commands are magicState.ts's. The GM's rest prompt and the Scene's night both read it (magicView.ts's `restRows`,
// nightRest.ts's `restApply`).
//   cutToCounts    a list cut to the patron's penalty
//   stillInMemory  today's spells that are not cast
//   afterRest      the ready spells and the choice after the rest
import { entryKey } from './magicState.ts';
import type { CharacterPlay, PreparedSpell } from './playState.ts';

/** A level's spells a day under the patron's penalty (`SpellsADay` of patronStanding.ts): 0 withholds the level. */
export interface LevelCut {
  level: number;
  count: number;
}

/** How a rest is limited: the levels the patron's penalty cuts (MP-2), and the spells out of reach with a lost book (#2204). */
export interface RestLimits {
  /** While disfavoured: each cut level keeps only its first `count` entries (0: none) when the list becomes ready. */
  cut?: readonly LevelCut[];
  /**
   * A book caster's: whether a spell is out of reach with a lost or destroyed book (`lostBooksOf`). It is not studied
   * anew; one still in memory stays ready. Absent: every spell comes back.
   */
  lost?: (spell: string) => boolean;
  /** The spells that the patron's own take the place of (`swappedOut`): no rest brings one back, chosen or not (pcp-6). */
  replaced?: ReadonlySet<string>;
}

/** A list cut to the penalty's counts: at each cut level its first `count` entries, in the list's order; others kept. */
export function cutToCounts(list: readonly PreparedSpell[], cut: readonly LevelCut[]): PreparedSpell[] {
  const left = new Map(cut.map((c) => [c.level, Math.max(0, c.count)]));
  return list.filter((p) => {
    const n = left.get(p.level);
    if (n === undefined) return true;
    left.set(p.level, n - 1);
    return n > 0;
  });
}

/** Today's ready spells less those whose castings are spent (the last of each spell and way spent first). */
export function stillInMemory(play: Pick<CharacterPlay, 'prepared' | 'spellsCast'>): PreparedSpell[] {
  const spent = new Map(Object.entries(play.spellsCast));
  return [...play.prepared].reverse().filter((p) => {
    const n = spent.get(entryKey(p)) ?? 0;
    if (n <= 0) return true;
    spent.set(entryKey(p), n - 1);
    return false;
  }).reverse();
}

/**
 * The spells after a rest that brings magic back (piece D): the chosen set ready (cut to the patron's penalty, MP-2),
 * nothing chosen anew, no casts. A spell of a lost book (`limits.lost`, #2204) stays ready only while it is in memory,
 * and a choice that names one is kept whole for when the book is found. The spells newly studied take their places
 * first; those in memory keep the places left at their level (`slots`), the ones the choice names before the others.
 */
export function afterRest(
  before: Pick<CharacterPlay, 'prepared' | 'chosen'> & Partial<Pick<CharacterPlay, 'spellsCast'>>,
  limits: RestLimits = {},
  slots: readonly number[] = [],
): Pick<CharacterPlay, 'prepared' | 'chosen' | 'spellsCast'> {
  const kept = (list: readonly PreparedSpell[]) => list.filter((p) => !limits.replaced?.has(p.spell));
  const play = { ...before, prepared: kept(before.prepared), chosen: before.chosen && kept(before.chosen) };
  const cut = limits.cut ?? [];
  const lost = limits.lost ?? (() => false);
  const inMemory = stillInMemory({ prepared: play.prepared, spellsCast: play.spellsCast ?? {} }).filter((p) => lost(p.spell));
  // Nothing chosen: today's list in its own order, less the lost books' spells that were cast.
  if (!play.chosen) return { prepared: cutToCounts(play.prepared.filter((p) => !lost(p.spell) || inMemory.includes(p)), cut), chosen: null, spellsCast: {} };

  const named = new Set(play.chosen.map(entryKey));
  const ready = play.chosen.filter((p) => !lost(p.spell));
  for (const p of [...inMemory.filter((m) => named.has(entryKey(m))), ...inMemory.filter((m) => !named.has(entryKey(m)))]) {
    const at = (list: readonly PreparedSpell[]) => list.filter((other) => other.level === p.level).length;
    // As many as are ready today always fit: the GM may set more than the slots, and level 0 has none of its own.
    if (at(ready) < Math.max(slots[p.level - 1] ?? 0, at(play.prepared))) ready.push(p);
  }
  return { prepared: cutToCounts(ready, cut), chosen: play.chosen.some((p) => lost(p.spell)) ? play.chosen : null, spellsCast: {} };
}
