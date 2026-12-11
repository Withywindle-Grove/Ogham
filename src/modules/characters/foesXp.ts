// Foes' XP when an encounter card closes (the level-up loop, LU13, #1090; rulings lu-33 to lu-36; page 86, frames
// 86-A2 and 86-A4, approved 2026-12-11). Pure: the foes on a card, one row a kind, with their XP each (`foesXpOf`), how
// many (the card's count; a dice count at its average, rounded down, as dice entry A opens it), whether Done asks, the
// sum, the words of the party XP line ("Bog lurker ×2"), and the pack's own words on which endings pay. No reads and no
// commands here: the encounter card's Done (`FoesXp.tsx`) runs them.
import { MEET_DICE_COUNT } from '../expedition/encounterPlay.ts';
import { xpSourcesOf } from '../library/levelUpRules.ts';
import { foesXpOf } from './partyXpRead.ts';

/** A foe as a card names it: its stat block's id and name, how many the card says, and its stat block as the pack has it. */
export interface FoeOnCard {
  id: string;
  name: string;
  /** "2", 2, "1d4"; null or blank for one. */
  count: string | number | null | undefined;
  /** The stat block's data (null where the packs don't have it). */
  data: Record<string, unknown> | null;
}

/** One kind of foe in the pop-up's table. */
export interface FoeXpRow {
  id: string;
  name: string;
  /** XP for one, as the pack gives it; null: no XP in the pack (the row counts 0, lu-36). */
  each: number | null;
  /** How many the pop-up opens at: the card's count, a dice count at its average, rounded down. */
  count: number;
  /** The dice the count was, for the quiet line ("Average of 1d4."); null for a fixed count. */
  dice: string | null;
}

/** The average of a dice count ("1d4" 2, "d6" 3, "2d6+1" 8), rounded down, never below 0; null for anything else. */
export function diceAverage(dice: string): number | null {
  const said = dice.trim();
  if (!MEET_DICE_COUNT.test(said)) return null;
  const [, n, sides, add] = /^([0-9]*)d([0-9]+)([+-][0-9]+)?$/i.exec(said)!;
  const many = n ? Number(n) : 1;
  return Math.max(0, Math.floor((many * (Number(sides) + 1)) / 2 + (add ? Number(add) : 0)));
}

/**
 * How many a card's count says (dice entry A): a whole number as written; a dice count at its average, rounded down,
 * with the dice kept for the quiet line; nothing (null, blank) is one. Anything else the app can't read is one too:
 * the GM sets it.
 */
export function countOf(count: string | number | null | undefined): { count: number; dice: string | null } {
  if (typeof count === 'number') return { count: Number.isInteger(count) && count >= 0 ? count : 1, dice: null };
  const said = (count ?? '').trim();
  if (/^\d+$/.test(said)) return { count: Number(said), dice: null };
  const average = said ? diceAverage(said) : null;
  return average === null ? { count: 1, dice: null } : { count: average, dice: said };
}

/** The pop-up's rows (86-A2, A4): one a kind of foe, in the card's order; a kind named twice is one row, its counts added. */
export function foesXpRows(foes: readonly FoeOnCard[]): FoeXpRow[] {
  const rows: FoeXpRow[] = [];
  for (const foe of foes) {
    const { count, dice } = countOf(foe.count);
    const before = rows.find((r) => r.id === foe.id);
    if (before) {
      before.count += count;
      before.dice = null;
      continue;
    }
    rows.push({ id: foe.id, name: foe.name, each: foesXpOf(foe.data ?? {}, 1), count, dice });
  }
  return rows;
}

/** Whether Done asks (lu-34, lu-36): an answer stands on the card's run, and at least one foe has XP in the pack. */
export const foesXpAsks = (answered: boolean, rows: readonly FoeXpRow[]): boolean => answered && rows.some((r) => r.each !== null);

/** The XP of the rows at these counts (a row with no XP counts 0). */
export const foesXpTotal = (rows: readonly FoeXpRow[], counts: readonly number[]): number => rows.reduce((sum, r, i) => sum + (r.each ?? 0) * Math.max(0, counts[i] ?? 0), 0);

/** The longest words a party XP line keeps (public.add_party_xp). */
const WHAT_MAX = 200;

/**
 * The party XP line's words (lu-35): the foes that give XP and their counts, "Bog lurker ×2", kinds joined by commas;
 * a kind at 0, or with no XP, is left out. Cut with "…" at the line's limit.
 */
export function foesXpWhat(rows: readonly FoeXpRow[], counts: readonly number[]): string {
  const words = rows
    .flatMap((r, i) => {
      const n = Math.max(0, counts[i] ?? 0);
      return r.each !== null && r.each > 0 && n > 0 ? [n > 1 ? `${r.name} ×${n}` : r.name] : [];
    })
    .join(', ');
  return words.length > WHAT_MAX ? `${words.slice(0, WHAT_MAX - 1).trimEnd()}…` : words;
}

/** The pack's own words on which endings pay (lu-34): the `note` of the `foes` entry in `xp.sources`; null with none. */
export const foesXpNote = (rulesSets: readonly Record<string, unknown>[]): string | null => xpSourcesOf(rulesSets).find((s) => s.id === 'foes')?.note ?? null;
