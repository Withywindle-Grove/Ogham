// K16a: a hoard's rows from a Treasure piece (docs/plans/dec-6-the-whole-pack-tab.md, row K16; pk-1, pf-6, pk-11,
// pg-1; the pack-format additions pf-24 and pf-24a; the Pack page's frame PK5). The rows the GM will hand out when a
// Treasure piece is tapped: the send command (K16b) and its sheets (K16c) come later.
// Pure, and for the GM's device only: a thing's worth is the GM's ("Value stays yours", pg-1), and nothing here is
// sent to a player.
//   * A treasure entry hands out coin if and only if it has a `coins` map (pf-24): `{ <the setting's coin key>: <whole
//     number, 0 or more> }`, as a purse holds coin. One coin row per such entry (pf-6: "coin is a row like any other"),
//     never one per hoard. `value` only says what a thing is worth and is never handed out as coin.
//   * An odd coin word is never guessed (pf-24a): the pack stores the amount under the coin it is read as, and says how
//     with `coinsReadAs: { printed, note }`. The row keeps the entry's text (the book's words as printed) and carries
//     the note; what is sent on is the `coins` map (PK5).
//   * A thing is a known item by its id, else a one-off by its words. An entry with both coins and a thing's worth
//     gives both rows.
import { plainLinks, plainTrimmed } from '../library/linkMarks.ts';
import { amountWords, inCoins, type Denomination } from '../inventory/coinWords.ts';
import { idsInFacts, type GmFacts } from './pieceNames.ts';
import { chunksOf, hoardWordsOf, magicItemOf } from './placeFromPack.ts';
import { PLACE_TEXT_MAX } from './placePlay.ts';

/** Coin by the setting's coin key, whole numbers (hard rule 8). */
export type Coins = Record<string, number>;

/** One amount of a coin row, in the setting's coin names ("40 herons"). */
export interface CoinAmount {
  key: string;
  amount: number;
  words: string;
}

/** A thing to hand out: a known item by its id, or a one-off by its words. */
export interface ThingRow {
  kind: 'thing';
  /** The treasure entry it comes from, by its place in the pack's list. */
  entry: number;
  /** The entry's words as the pack writes them, link marks read as their words. */
  text: string;
  /** The line's own words where `text` isn't them, as for a thing a person holds ('' when it has none; #2285). */
  look?: string;
  /** The item's id when the setting has it; null for a one-off. */
  itemId: string | null;
  /** The pack's `itemId` when the setting has no such item: kept, never dropped silently (the row is a one-off). */
  unknownItemId?: string;
  /** What it is worth (`value`), the GM's alone (pg-1); null when the pack gives none. */
  worth: Coins | null;
  /**
   * Whether `worth` is each one's or the whole entry's (F8, G-232; #342: the entry's `valueOf`, the lot by default), the
   * GM's like the worth: `thingWorth` reads the two together. Not named `valueOf`: every object has that method, so a row
   * missing the field would still seem to have it.
   */
  valuedAs: 'each' | 'lot';
  /** How many the row hands out (B15, p2p-28: a treasure entry's `qty`, b15f-1; a whole number of 1 or more); 1 when not given. */
  qty: number;
  /**
   * The single pieces the row sends, when that isn't `qty` (KG-6, P-7; 07 items: "A `qty` counts bundles"): the entry's
   * `units` (a whole number of 1 or more, which wins over `qty`), else `qty` times the item's `bundle`. Left out when it
   * is `qty`; read it with `thingPieces`. Treasure here words the row (`stackWords`).
   */
  pieces?: number;
  /**
   * What the senses tell of the magic item this thing is (b15f-2: the pack's `magicItem.noticed`), the players' to read
   * once drawn, never mixed with the truth; kept here with the thing as found and drawn nowhere before 5 December. Null
   * otherwise.
   */
  noticed: string | null;
  /** The real name of the magic item this thing is (B15, p2p-29: the entry's `magicItem`), the GM's alone; null otherwise. */
  magic: string | null;
}

/** Coin to hand out: one entry's `coins`. */
export interface CoinRow {
  kind: 'coin';
  entry: number;
  /** The entry's words as printed (pk-11, PK5: the book's words, "200 hn."). */
  text: string;
  /** Its amounts in the setting's coin order and names; a coin at 0 is kept as the pack wrote it. */
  amounts: CoinAmount[];
  /** What is sent on: the coins the setting knows, at whole amounts. */
  coins: Coins;
  /** How an odd coin word was read, in the pack's words (pf-24a); null when the pack says nothing. */
  readAs: { printed: string; note: string } | null;
  /**
   * The keys of `coins` this setting can't hand out: not one of its coins, or an amount that isn't a whole number of 0
   * or more. Reported, never guessed and never dropped silently.
   */
  notCoins: string[];
}

export type HoardRow = ThingRow | CoinRow;

/** The rows a tap on a Treasure piece offers: its hoard (pf-6) and the hoard's name; a lone entry is a hoard of one. */
export interface Hoard {
  name: string | null;
  /** The hoard's own line of words (B15, p2p-28: the place's `hoards`), as the piece shows it; null for a hoard without. */
  words: string | null;
  rows: HoardRow[];
}

const isObject = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value);
const words = (value: unknown): string => (typeof value === 'string' ? value.trim() : '');
const whole = (value: unknown): value is number => typeof value === 'number' && Number.isInteger(value) && value >= 0;

/** The words a Treasure piece was made from: the entry's text, links read as their words, split as the pieces are. */
/** No item comes in a bundle: what a caller that knows no bundles passes. */
const NO_BUNDLES: ReadonlyMap<string, number> = new Map();

const pieceParts = (text: string): string[] => chunksOf(plainLinks(text), PLACE_TEXT_MAX);

/** A thing's worth as the pack gives it: its whole amounts, or null for none. */
function worthOf(value: unknown): Coins | null {
  if (!isObject(value)) return null;
  const out: Coins = {};
  for (const [key, amount] of Object.entries(value)) if (whole(amount)) out[key] = amount;
  return Object.keys(out).length > 0 ? out : null;
}

function coinRow(entry: Record<string, unknown>, index: number, text: string, setting: readonly Denomination[]): CoinRow {
  const given = entry.coins as Record<string, unknown>;
  const known = new Map(setting.map((coin) => [coin.key, coin]));
  const amounts: CoinAmount[] = [];
  const coins: Coins = {};
  for (const coin of setting) {
    const amount = given[coin.key];
    if (!Object.hasOwn(given, coin.key) || !whole(amount)) continue;
    amounts.push({ key: coin.key, amount, words: amountWords(coin, amount)! });
    coins[coin.key] = amount;
  }
  const notCoins = Object.entries(given)
    .filter(([key, amount]) => !known.has(key) || !whole(amount))
    .map(([key]) => key);
  const readAs = isObject(entry.coinsReadAs) && words(entry.coinsReadAs.printed) && words(entry.coinsReadAs.note)
    ? { printed: words(entry.coinsReadAs.printed), note: plainTrimmed(entry.coinsReadAs.note) }
    : null;
  return { kind: 'coin', entry: index, text, amounts, coins, readAs, notCoins };
}

function thingRow(entry: Record<string, unknown>, index: number, text: string, items: ReadonlySet<string>, bundles: ReadonlyMap<string, number>): ThingRow {
  // An `itemRef` names the setting's item (EB5): "<meta.id>:<id>", found in `items` by those words.
  const id = words(entry.itemId) || words(entry.itemRef);
  const qty = whole(entry.qty) && entry.qty >= 1 ? entry.qty : 1;
  const magic = magicItemOf(entry);
  const row: ThingRow = { kind: 'thing', entry: index, text, itemId: id && items.has(id) ? id : null, worth: worthOf(entry.value), valuedAs: treasureValueOf(entry), qty, magic: magic?.name ?? null, noticed: magic?.noticed || null };
  if (id && !items.has(id)) row.unknownItemId = id;
  // KG-6 (P-7): `units` are single pieces and win; else `qty` counts whole bundles of the setting's item (a one-off, 1).
  const units = whole(entry.units) && entry.units >= 1 ? entry.units : null;
  const pieces = units ?? qty * (row.itemId ? (bundles.get(row.itemId) ?? 1) : 1);
  if (pieces !== qty) row.pieces = pieces;
  return row;
}

/** One entry's rows, thing first: a thing (an item, or the words of one with no coins, or a worth beside its coins), then its coin. */
function rowsOf(entry: Record<string, unknown>, index: number, setting: readonly Denomination[], items: ReadonlySet<string>, bundles: ReadonlyMap<string, number>): HoardRow[] {
  const text = plainLinks(words(entry.text));
  const hasCoins = isObject(entry.coins);
  const isThing = !!words(entry.itemId) || !!words(entry.itemRef) || !hasCoins || entry.value !== undefined;
  return [...(isThing ? [thingRow(entry, index, text, items, bundles)] : []), ...(hasCoins ? [coinRow(entry, index, text, setting)] : [])];
}

/**
 * The hoard behind a Treasure piece (pf-6, pk-1), as rows to hand out, in the pack's order. `place` is the place's pack
 * entry (its `treasure` list), `coins` the setting's coins (`denominationsOf`), `items` the item ids the setting has.
 * The piece is found by the words it was made from (`composePackPlace` makes one piece per treasure entry, or several
 * parts of a long one); its hoard is every entry at the place sharing its `hoard` name, or the entry alone. No
 * treasure behind the piece: no rows. `bundles` is each item's `bundle` over 1, by the same keys as `items` (KG-6). Never
 * throws; changes nothing it is given.
 */
export function hoardRows(
  piece: { kind: string; text: string; lead?: string | null },
  place: Record<string, unknown>,
  coins: readonly Denomination[],
  items: ReadonlySet<string>,
  bundles: ReadonlyMap<string, number> = NO_BUNDLES,
): Hoard {
  const none: Hoard = { name: null, words: null, rows: [] };
  if (piece.kind !== 'treasure' || !Array.isArray(place.treasure)) return none;
  const entries = place.treasure as unknown[];
  // A hoard with its own words is one piece led by its name (B15): found by that name, so the GM may change its words.
  const lead = (piece.lead ?? '').trim();
  const hoardWords = lead ? hoardWordsOf(place).get(lead) : undefined;
  if (hoardWords !== undefined) {
    const members = entries.flatMap((e, index) => (isObject(e) && words(e.text) !== '' && words(e.hoard) === lead ? [[e, index] as const] : []));
    return { name: lead, words: hoardWords, rows: members.flatMap(([e, index]) => rowsOf(e, index, coins, items, bundles)) };
  }
  const said = piece.text.trim();
  const at = entries.findIndex((e) => isObject(e) && words(e.text) !== '' && pieceParts(words(e.text)).includes(said));
  if (at < 0) return none;
  const tapped = entries[at] as Record<string, unknown>;
  const name = words(tapped.hoard) || null;
  const members = entries.flatMap((e, index) => (isObject(e) && words(e.text) !== '' && (index === at || (name !== null && words(e.hoard) === name)) ? [[e, index] as const] : []));
  return { name, words: null, rows: members.flatMap(([e, index]) => rowsOf(e, index, coins, items, bundles)) };
}

/**
 * The thing a piece that names one hands out (FX3-11, fx3-12; page 77, 77-I1: "Lantern of the Drowned" carries Give…):
 * a magic item's piece (`magicPieceOf`), or a piece whose GM facts name an item ("Item: <id>", `idsInFacts`) that one
 * of the place's treasure entries is. The hoard is that entry's thing row alone, keyed as the Treasure piece's own row,
 * so a send from either piece is one send of one row. A Treasure piece (its hoard is `hoardRows`) and a person's piece
 * hand out nothing here; no such entry: no rows. Never throws; changes nothing it is given.
 */
export function thingPieceHoard(
  piece: { kind: string; lead?: string | null; gm?: GmFacts },
  place: Record<string, unknown>,
  coins: readonly Denomination[],
  items: ReadonlySet<string>,
  bundles: ReadonlyMap<string, number> = NO_BUNDLES,
): Hoard {
  const none: Hoard = { name: null, words: null, rows: [] };
  if (piece.kind === 'treasure' || piece.kind === 'person' || !Array.isArray(place.treasure)) return none;
  const entries = place.treasure as unknown[];
  const magic = magicPieceOf(piece, place);
  const named = piece.gm ? idsInFacts(piece.gm).find((id) => id.kind === 'item')?.id : undefined;
  const at = magic ? magic.entry : named ? entries.findIndex((e) => isObject(e) && words(e.text) !== '' && (words(e.itemId) === named || words(e.itemRef) === named)) : -1;
  const entry = at < 0 ? undefined : entries[at];
  if (!isObject(entry)) return none;
  const thing = rowsOf(entry, at, coins, items, bundles).filter((r) => r.kind === 'thing');
  return { name: magic?.name ?? null, words: null, rows: thing };
}

/**
 * A table row's treasure (F7, G-231; 07 tables): its `treasure` list read in the hoard's shape, as rows to hand out, in
 * the pack's order; a thing's worth and its magic item's truth stay with it, the GM's (a table is the GM's: the
 * database keeps it from players). `entry` is the place in the row's own list. No list: no rows. Never throws. Nothing
 * hands a row's treasure out yet (A-2: its screen waits for the designer's page).
 */
export function rowTreasure(row: unknown, coins: readonly Denomination[], items: ReadonlySet<string>, bundles: ReadonlyMap<string, number> = NO_BUNDLES): HoardRow[] {
  if (!isObject(row) || !Array.isArray(row.treasure)) return [];
  return (row.treasure as unknown[]).flatMap((e, index) => (isObject(e) && words(e.text) !== '' ? rowsOf(e, index, coins, items, bundles) : []));
}

/** Whether a treasure line of the place is of this hoard, or is this item, as the pack writes it: before the setting is read. */
export function namesTreasure(place: Record<string, unknown> | null, by: 'hoard' | 'item', name: string): boolean {
  if (!Array.isArray(place?.treasure)) return false;
  return (place.treasure as unknown[]).some((line) => isObject(line) && (by === 'hoard' ? words(line.hoard) === name : words(line.itemId) === name || words(line.itemRef).split(':').pop() === name));
}

/**
 * Whether a treasure entry's worth (`value`) is each one's or the lot's (F8, G-232): `"each"` when the pack says so,
 * else the lot (the default; any other value is the checker's note). Read as the entry's own field only: every object
 * has a `valueOf` method, which is never mistaken for the pack's word.
 */
export function treasureValueOf(entry: unknown): 'each' | 'lot' {
  return isObject(entry) && Object.getOwnPropertyDescriptor(entry, 'valueOf')?.value === 'each' ? 'each' : 'lot';
}

/**
 * What a thing row is worth in all (#342; F8): its `worth` as given when that is the lot's, or each one's times how
 * many; null when the pack gives no worth. The GM's alone (pg-1). Whole numbers in, whole numbers out (hard rule 8). Pure.
 */
export function thingWorth(row: Pick<ThingRow, 'worth' | 'valuedAs' | 'qty'>): Coins | null {
  if (!row.worth || row.valuedAs === 'lot') return row.worth;
  return Object.fromEntries(Object.entries(row.worth).map(([key, amount]) => [key, amount * row.qty]));
}

/**
 * What `n` of `of` like things are worth, where all of them are worth `worth` (#2360): each amount shared out where it
 * divides, else the whole price shared out in the setting's smaller coins. Null where one's share is no whole number of
 * them: a price is never rounded (hard rule 8). Pure.
 */
export function shareOf(worth: Coins, of: number, n: number, coins: readonly Denomination[]): Coins | null {
  if (n === of) return worth;
  const amounts = Object.entries(worth);
  if (amounts.every(([, amount]) => amount % of === 0)) return Object.fromEntries(amounts.map(([key, amount]) => [key, (amount / of) * n]));
  const valueOf = new Map(coins.map((coin) => [coin.key, coin.valueInBase]));
  const all = amounts.reduce((sum, [key, amount]) => sum + amount * (valueOf.get(key) ?? NaN), 0);
  // One's share is written first: what can't be said of one is not said of some.
  const largest = Math.max(...amounts.map(([key, amount]) => (amount > 0 ? (valueOf.get(key) ?? 0) : 0)));
  return all % of === 0 && inCoins(coins, all / of, largest) ? inCoins(coins, (all / of) * n, largest) : null;
}

/**
 * What is worth telling of a thing row with `left` of its single pieces still there (`thingPieces`): all of it `thingWorth`;
 * a part, its share (`shareOf`). Null with no worth, and when the price does not divide: what is left is worth can't be
 * known. The GM's alone (pg-1). Pure.
 */
export function leftWorth(row: Pick<ThingRow, 'worth' | 'valuedAs' | 'qty' | 'pieces'>, left: number, coins: readonly Denomination[]): Coins | null {
  const all = thingWorth(row);
  return all && shareOf(all, thingPieces(row), left, coins);
}

/**
 * What `n` picked of a thing row's single pieces are worth (#2384), all of them too: null with no worth, and where one's
 * share can't be said (`shareOf`), since a number that is picked is counted one by one. The GM's alone (pg-1). Pure.
 */
export function pickedWorth(row: Pick<ThingRow, 'worth' | 'valuedAs' | 'qty' | 'pieces'>, n: number, coins: readonly Denomination[]): Coins | null {
  return leftWorth(row, 1, coins) && leftWorth(row, n, coins);
}

/** How many single pieces a thing row sends (KG-6, P-7): its `pieces`, else its `qty`. Pure. */
export const thingPieces = (row: Pick<ThingRow, 'qty' | 'pieces'>): number => row.pieces ?? row.qty;

/**
 * The thing a magic item's piece tells the truth of (B15, p2p-29): the piece is led by the item's real name, and the
 * place's treasure entry whose `magicItem` has that name is the thing (`entry`, its place in the treasure list, as a
 * hoard row's). Null for any other piece, or when no entry has that name. Pure; never throws.
 */
export function magicPieceOf(piece: { kind: string; lead?: string | null }, place: Record<string, unknown>): { entry: number; name: string } | null {
  const lead = (piece.lead ?? '').trim();
  if (piece.kind !== 'other' || !lead || !Array.isArray(place.treasure)) return null;
  const entry = (place.treasure as unknown[]).findIndex((e) => isObject(e) && words(e.text) !== '' && magicItemOf(e)?.name === lead);
  return entry < 0 ? null : { entry, name: lead };
}

/**
 * The things in a send that arrive named (B15, page 30, HM3's pick): each thing row with a magic item whose piece is
 * revealed (`revealed`: shown to some group by a show not undone, hidden since or not), as `find.give`'s `named` (its
 * piece, and its place among the send's things). Whichever group's card it is sent from (the local review of #10, under
 * sw-8: a name revealed is everyone's). Every such thing, not only the first (the local review of #1101). Pure.
 */
export function namedThings(
  rows: readonly HoardRow[],
  pieces: readonly { id: string; kind: string; lead?: string | null }[],
  place: Record<string, unknown>,
  revealed: ReadonlySet<string>,
): { piece: string; thing: number }[] {
  const things = rows.filter((r): r is ThingRow => r.kind === 'thing');
  return things.flatMap((thing, at) => {
    const piece = thing.magic ? pieces.find((p) => revealed.has(p.id) && magicPieceOf(p, place)?.entry === thing.entry) : undefined;
    return piece ? [{ piece: piece.id, thing: at }] : [];
  });
}
