// The Player tab's pinned spells At hand, one block each (Player sitting piece 2; frame M4g), read from the Magic tab's
// rows (magicView.ts's `magicTabLevels`). Moved out of magicView.ts by MP-2 (#990) to keep each file at 400 lines (cs-10).
import { heldBack, type Withheld } from './magicTabView.ts';
import { withKindred, type KindredPower } from './kindredPowers.ts';
import { magicTabLevels, type TabCantrips } from './magicView.ts';
import { livePins, type CharacterPlay, type Pin } from './playState.ts';

/**
 * One pinned spell's block At hand (Player sitting piece 2; frame M4g): the spell, and its castings today. A spell in
 * the book but not ready today keeps its block, with no castings and no level (psb-5); the caller reads the book's.
 */
export type PinnedSpellBlock =
  | { spell: string; ready: false }
  | {
      spell: string;
      ready: true;
      /** Castings today, every level together (psb-6: one block for the spell). */
      times: number;
      left: number;
      /** The lowest level it is ready at, for its name and facts. */
      level: number;
      /** The level Cast spends: the lowest with a casting left, as the Magic tab's first row for it; null with none. */
      castLevel: number | null;
      /** The level the patron withholds, when Cast has only withheld ones to spend (#1005). */
      withheld?: number;
      /** Cast has a casting to spend, but the patron's standing is not known: it says so, and spends nothing. */
      unread?: true;
      /** The casting Cast spends is memorised the reversed way (MP-2): the cast passes it on. */
      castReversed?: true;
      /** A power's limit in the book's words (#2520), where the pack writes them. With `atWill`, words alone: no Cast (#2661). */
      limitWords?: string;
      /** A rune (#2521): to read, with no Cast. */
      rune?: true;
      usesPerDay?: number; atWill?: true; // a glimmer's uses a day, passed on with its cast (MG3, SB-5); none: atWill, no count (M6)
    };

/**
 * The pinned spells At hand, in the pins' order (pss-5, psb-5, psb-6). Pins are read through `livePins`: a spell pin is
 * live while the spell is ready today or `inBook` says the caster has it; a pin whose spell has left the book is
 * ignored, and stays stored. A spell ready at two levels is one block counting both; read as on the Magic tab (MG3).
 */
export function pinnedSpellBlocks(pins: readonly Pin[], play: Pick<CharacterPlay, 'prepared' | 'spellsCast'>, inBook: (spell: string) => boolean, cantrips: TabCantrips | null = null, withheld: Withheld = new Set(), kindred: readonly KindredPower[] = []): PinnedSpellBlock[] {
  const levels = withKindred(magicTabLevels(play, [], undefined, cantrips), kindred), ready = levels.flatMap((l) => l.rows);
  const live = livePins(pins, { spell: (key) => inBook(key) || ready.some((r) => r.spell === key), trait: () => false });
  return live.map(({ key }): PinnedSpellBlock => {
    const rows = ready.filter((r) => r.spell === key);
    const first = rows[0];
    if (!first) return { spell: key, ready: false };
    const times = rows.reduce((n, r) => n + r.times, 0);
    const left = rows.reduce((n, r) => n + r.left, 0);
    // The Magic tab's rows: a withheld one casts nothing, and says so before "none left".
    const castRow = rows.find((r) => r.offersCast && !heldBack(r, withheld));
    const kept = castRow ? undefined : rows.find((r) => heldBack(r, withheld) === 'withheld')?.level;
    const unread = !castRow && rows.some((r) => r.offersCast && heldBack(r, withheld) === 'unread');
    return { spell: key, ready: true, level: first.level, times, left, castLevel: castRow?.level ?? null, ...(kept !== undefined ? { withheld: kept } : {}), ...(unread ? { unread } : {}), ...(castRow?.reversed ? { castReversed: true as const } : {}), ...(first.usesPerDay ? { usesPerDay: first.usesPerDay } : {}), ...(levels.some((l) => l.group === 'always' && l.rows.some((r) => r.spell === key && r.usesPerDay === undefined)) ? { atWill: true as const } : {}), ...(first.power?.words ? { limitWords: first.power.words } : {}), ...(first.power?.rune ? { rune: true as const } : {}) };
  });
}
