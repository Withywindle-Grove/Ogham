// Two hands (docs/specs/pack-tab.md, PKT5; #1876; pkb-5, pkb-7; before it fx3-11, #822, which counted weapons only): In
// hand always works. All that is in hand counts, a weapon, a held shield, a light; a worn thing takes no hand. An item's
// hands are its pack's `hands`, 1 when not given. What is replaced goes to Carried loose; with two things or more in hand
// and one hand needed, the player says which (`ask`, then `replace`). One shield at most (#2686): a new one takes the
// place of the one in hand, and nothing is asked. The equip plan (LR-12, #1083; ap5-8) holds the rule:
// `inventory.equip` and `inventory.equipAnyway` work it out from the line and the lines the screen shows, and it feeds
// their write (what goes out of hand in the same request, so one Undo brings back what was in hand), the change and its
// prediction, and the toast's words. The screens pass only the line, the lines and the player's pick; none works out what
// is put away.
import type { InventoryLine } from './inventory.ts';
import { listWords } from '../../core/nameWords.ts';
import { isWornSlot, shownName, wornText } from './packView.ts';

/** The hands a character has. */
export const HANDS = 2;

/**
 * How many hands an item takes: those this character needs for it (`handsFor`, #2651), else its own `hands`; a whole
 * number of 1 or more, else 1 (the pack's silence never blocks).
 */
export function handsOf(line: Pick<InventoryLine, 'details' | 'handsFor'>): number {
  const hands = line.handsFor ?? line.details.hands;
  return typeof hands === 'number' && Number.isInteger(hands) && hands >= 1 ? hands : 1;
}

/** The hands that some of the lines take for their user (`handsFor`), by the line's id, kept for a plan made later. */
export type HandsKept = Readonly<Record<string, number>>;

/** The lines with the hands kept for them; the others as they are. */
export const withHandsKept = (lines: readonly InventoryLine[], kept: HandsKept | undefined): InventoryLine[] =>
  lines.map((l) => (kept && Object.hasOwn(kept, l.id) ? { ...l, handsFor: kept[l.id]! } : l));

/** What the plan reads of the thing put on: a line carried, or one about to be bought into the hands (#1016). */
export type PutOnLine = Pick<InventoryLine, 'id' | 'name' | 'category' | 'details' | 'equipped' | 'handsFor'>;

/** What putting `line` on does beside it: the lines it takes out of hand, and the toast's words (sc-4). */
export interface EquipPlan {
  putAway: InventoryLine[];
  words: string;
  /** What is in hand, when the player must say which of it `line` replaces; empty when nothing is to be asked. */
  ask: InventoryLine[];
}

/** Said when a thing is put in hand and no pick was given though one is needed. */
export const HANDS_FULL = { title: 'Both hands full.', question: 'Which do you replace?' };

/**
 * The plan of putting `line` on, beside the carrier's `lines` as the screen shows them. `first`: the ids the equip
 * warning's offer takes off before it: they are out of hand by then, so they count for no hands and are not put away
 * again (#1021, #1098). `replace`: the id the player picked when the plan asked; one that is no longer in hand asks again.
 */
export function equipPlan(line: PutOnLine, lines: readonly InventoryLine[], first: readonly string[] = [], replace: string | null = null): EquipPlan {
  const held = goesInHand(line) ? lines.filter((l) => l.id !== line.id && !first.includes(l.id) && wornText(l) === 'In hand') : [];
  const { putAway, ask } = handsPlan(handsOf(line), isShield(line) ? held.filter(isShield) : [], held, replace);
  return { putAway, ask, words: inHandWords(line, putAway) };
}

/** Whether putting `line` on takes a hand: not what is worn, nor what is in hand already. */
const goesInHand = (line: PutOnLine) => !line.equipped && !isWornSlot(line.details.slot);

/** Whether a thing is a shield, held in a hand: one strapped on (slot `worn`) is not. */
const isShield = (line: Pick<InventoryLine, 'details'>) => line.details.slot === 'shield';

/**
 * The spec's table, in its order: the new thing needs both hands, all goes; a new shield, the `shields` in hand go, alone;
 * all fits, nothing goes; one thing is in hand, it goes; else the one picked goes, alone (a pack already past two hands
 * keeps the rest).
 */
function handsPlan(needs: number, shields: InventoryLine[], held: InventoryLine[], replace: string | null): Pick<EquipPlan, 'putAway' | 'ask'> {
  if (needs < HANDS && shields.length > 0) return { putAway: shields, ask: [] };
  const used = held.reduce((sum, l) => sum + handsOf(l), needs);
  if (used <= HANDS) return { putAway: [], ask: [] };
  if (needs >= HANDS || held.length <= 1) return { putAway: held, ask: [] };
  const picked = held.filter((l) => l.id === replace);
  return { putAway: picked, ask: picked.length > 0 ? [] : held };
}

/** The toast after a thing goes in hand (sc-4): "Eel knife in hand; Boat hook put away", naming each put away. */
export function inHandWords(line: Pick<InventoryLine, 'name'>, putAway: readonly Pick<InventoryLine, 'name'>[]): string {
  const said = `${shownName(line.name)} in hand`;
  if (putAway.length === 0) return said;
  return `${said}; ${listWords(putAway.map((l) => shownName(l.name)))} put away`;
}
