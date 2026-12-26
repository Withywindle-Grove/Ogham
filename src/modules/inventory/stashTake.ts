// A take from the Party Stash in words (K12, pk-2; pack/08 frame PK4b, approved 2026-11-14): the toast, in the log line's
// words with what it did to the taker's load ("Wren took Silver ewer. Load 413 of 1,200 coins’ weight."); over the limit
// the taker is told, never blocked ("Over the limit: 1,263 of 1,200.").
import type { CarriedLoad } from './encumbrance.ts';
import type { InventoryLine } from './inventory.ts';
import { countWords, shownName } from './packView.ts';

/**
 * Offline, a tap on Take says why it waits (PK7b; question 6): the stash's things and its coin alike. A row's Take and
 * the coin's Take… open the blocked-action pop-up with the title and why (⚑ 7, re-ruled "A" 25 Nov); so do the Take
 * sheet's and the Take coin sheet's accents when the network drops while they are open (26 Nov).
 */
export const TAKE_OFFLINE_TITLE = 'You’re offline';
export const TAKE_OFFLINE_WHY = 'Taking from the stash needs the party’s latest, so it waits until you’re back.';

const num = (n: number) => n.toLocaleString('en');
const outOf = (n: number, most: number | null) => `${num(n)}${most !== null ? ` of ${num(most)}` : ''}`;

/** "Load 413 of 1,200 coins’ weight." (by coins), "Load 9 of 12 slots." (by slots); null where no load is counted. */
export function takeLoadWords(load: CarriedLoad): string | null {
  if (load.mode !== 'coin' && load.mode !== 'slot') return null;
  return `Load ${outOf(load.load, load.capacity)} ${load.mode === 'coin' ? 'coins’ weight' : 'slots'}.`;
}

/** A load past its limit in words ("Over the limit: 1,263 of 1,200."), for a take's toast and a give's; null within it. */
export const overLimitWords = (load: CarriedLoad): string | null =>
  (load.mode === 'coin' || load.mode === 'slot') && load.over ? `Over the limit: ${outOf(load.load, load.capacity)}.` : null;

/**
 * Take's toast (PK4b): "<Taker> took <thing>." and the taker's load after it; past the limit, the load is a warning
 * line of its own ("Over the limit: 1,263 of 1,200."), and the take stands (told, not blocked; ⚑ 18).
 */
export function takeToast(taker: string, line: Pick<InventoryLine, 'name' | 'details'>, qty: number, load: CarriedLoad): { text: string; warning: string | null } {
  // One thing by the pack's own name ("Wren took Torch."; ⚑ 5 ruled A, 24 Nov), more by the pack's count words.
  const text = `${taker} took ${qty === 1 ? shownName(line.name) : countWords(line, qty)}.`;
  const over = overLimitWords(load);
  if (over) return { text, warning: over };
  const said = takeLoadWords(load);
  return { text: said ? `${text} ${said}` : text, warning: null };
}

/** How many a stack's box asks for (Give's too): a whole number from 1 to what there is, or null. */
export function readTake(typed: string, has: number): number | null {
  const text = typed.trim();
  if (!/^\d+$/.test(text)) return null;
  const n = Number(text);
  return n >= 1 && n <= has ? n : null;
}
