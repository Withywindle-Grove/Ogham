// Giving what a person carries (#1672; page 97, 97-G27): how many of a row the Give sheet asks about, its title, what a
// send of her rows carries, and the toasts' words. What she holds is `personHolds.ts`. Pure: no database, no screen.
import { withThe } from '../../core/nameWords.ts';
import type { Denomination } from '../inventory/coinWords.ts';
import { coinUnits, readAt, settingThing, type FindThing, type ReadFrom } from './findSend.ts';
import { ALL, taken, type SentRow, type Take } from './hoardUnits.ts';
import { heldCoinUnits, heldCoinWords, heldPieces, heldThingWords, lowerArticle, type HeldState, type HeldThing } from './personHolds.ts';

/**
 * How many of a row the Give sheet asks about (#1672): a thing's pieces still with her, or a purse of one coin's count;
 * a purse of several coins goes whole (1), since one count can't say how many of which.
 */
export const heldCount = (thing: HeldThing): number =>
  thing.treasure === 'coin' ? (heldCoinUnits(thing).length === 1 ? (thing.remaining ?? heldCoinUnits(thing)[0]!.of) : 1) : (thing.remaining ?? heldPieces(thing));

/** Some of a row in words: "Oil flask ×3", "12 herons"; all of it as her row names it. */
export function heldSomeWords(thing: HeldThing, n: number, denominations: readonly Denomination[]): string {
  if (n >= heldCount(thing)) return thing.treasure === 'coin' ? (thing.sends ?? thing.name) : heldThingWords(thing);
  return thing.treasure === 'coin' ? heldCoinWords({ [heldCoinUnits(thing)[0]!.coin!]: n }, denominations) : heldThingWords({ ...thing, remaining: n });
}

/** The Give sheet's title for a row of hers: "Give the Iron key", "Give Oil flask ×2", "Give 12 herons", "Give a string of rings". */
export function heldGiveTitle(thing: HeldThing, n: number, denominations: readonly Denomination[]): string {
  const said = lowerArticle(heldSomeWords(thing, n, denominations));
  return `Give ${thing.treasure === 'coin' || heldCount(thing) > 1 || /^(a|an|some) /.test(said) ? said : withThe(said)}`;
}

/**
 * Coin's send toast, as a find's (74-C1, 74-C2): "Sent to Wren: 240 herons." or "Put in the party stash: 240 herons.";
 * it names what the send carries (`sends`), never a coin the setting doesn't list, which stays unsent.
 */
export const heldCoinSentWords = (coin: Pick<HeldThing, 'name' | 'sends'>, to: string | null, nameOf: (id: string) => string): string =>
  `${to === null ? 'Put in the party stash' : `Sent to ${nameOf(to)}`}: ${coin.sends ?? coin.name}.`;

/**
 * Coin a send can't carry: every key in it is one the setting doesn't list ("7 zz"), so its sheet offers no send and
 * says why instead (#805 round 2's ⚑, ruled (a) by Francis, 9 Dec 2026); a send of it would carry nothing.
 */
export const cannotSendCoin = (thing: Pick<HeldThing, 'treasure' | 'coins'>): boolean => thing.treasure === 'coin' && Object.keys(thing.coins ?? {}).length === 0;

/**
 * Whether a row of her sheet can be given now (FX3-11, fx3-12, fx3-14): she still holds it, and it is not coin a send
 * can't carry. Such a row ends with the give icon, and Send all sends every one.
 */
export const heldGivable = (thing: Pick<HeldState, 'sent' | 'treasure' | 'coins'>): boolean => thing.sent === null && !cannotSendCoin(thing);

/**
 * What a send of her rows carries (FX3-11, fx3-12: Send all; one row too): each thing by its library entry, else by its
 * words, with its count; her coin rows' coins added together, the setting's coins only (hard rule 8); a lump a thing by
 * its words, its worth never sent; and the rows' held keys for the log. `from`: where her entry was read (`ReadFrom`). Pure.
 */
export function heldSendOf(rows: readonly HeldThing[], take: Take = ALL, from: ReadFrom | null = null): { things: FindThing[]; coins: Record<string, number>; rows: SentRow[] } {
  const things: FindThing[] = [];
  const coins: Record<string, number> = {};
  const sent: SentRow[] = [];
  for (const row of rows) {
    if (row.treasure === 'coin') sent.push(...coinUnits(row.key, row.coins ?? {}, coins, take));
    else {
      // In single pieces (KG-6, P-7): a bundle's `qty` times its `bundle`, or the line's `units`.
      const of = heldPieces(row);
      const units = taken({ key: row.key, qty: of, of }, take);
      if (!units) continue;
      things.push(readAt(row.libraryEntryId ? settingThing(row.libraryEntryId, row.bookName ?? null, units.qty, row.look) : { name: row.name, qty: units.qty }, row.key, from));
      sent.push(units);
    }
  }
  return { things, coins, rows: sent };
}

/** What Send all carries, said once on the Send step (PK5): "Warden’s lantern, Iron key, 240 herons", as her rows name them. */
export const heldSendAllWords = (rows: readonly Pick<HeldThing, 'name' | 'qty' | 'remaining' | 'treasure' | 'sends'>[]): string =>
  rows.map((r) => (r.treasure === 'coin' ? (r.sends ?? r.name) : heldThingWords(r))).join(', ');

/** Send all's toast, as a find's (PK5b): "Sent to Wren: Warden’s lantern, Iron key, 240 herons." or "Put in the party stash: …". */
export const heldAllSentWords = (rows: readonly Pick<HeldThing, 'name' | 'qty' | 'remaining' | 'treasure' | 'sends'>[], to: string | null, nameOf: (id: string) => string): string =>
  `${to === null ? 'Put in the party stash' : `Sent to ${nameOf(to)}`}: ${heldSendAllWords(rows)}.`;

/** That sheet's line, in place of where it goes: "The setting has no such coin, so it can’t be sent.". */
export const CANNOT_SEND_COIN_WORDS = 'The setting has no such coin, so it can’t be sent.';
