// dec5-gaps piece F (#192; G-228, dg-10 to dg-16, dg-19; page 50, approved by Francis 2026-11-28 with findings 1, 5
// and 6): what a person carries. Her pack lists it (`npcs[].holds`, 07 §5); the importer keeps it on her library entry,
// which is GM-only (kind `npc`), so it never reaches a player. What she still holds is read from the GM's log at every
// place (`sentHeld`, piece E; dg-12's technical pick), never stored. Pure: no database, no screen.
import { capitalised } from '../../core/chargeUnit.ts';
import { amountWords, priceWords, type Denomination } from '../inventory/coinWords.ts';
import { plainLinks } from '../library/linkMarks.ts';
import { idsOfEntry, ofKindByRef } from '../library/stack.ts';
import { heldKey, type LiveSend } from './findSend.ts';
import { countsOf, heldLineId, heldTreasureOf, whole, type HeldTreasure } from './heldTreasure.ts';
import { leftWorth, pickedWorth, type ThingRow } from './hoard.ts';
import type { RowUnits, Take } from './hoardUnits.ts';
import { heldMagicOf, type MagicOnSheet } from './magicOnSheet.ts';

/** A library entry as the campaign's setting rules hold it (`CampaignEntry`): the fields read here. */
export interface HoldsEntry {
  packId: string;
  kind: string;
  packEntryId: string;
  name: string;
  data: unknown;
  /** The campaign's library entry id, which the send names (`find.give`'s `libraryEntryId`). */
  entryId?: string;
}

/** One thing she carries, found in an attached pack. */
export interface HeldThing {
  /**
   * Its held key in the log (`heldKey`): the person's id and the item's bare id; for another line of an item she has
   * already, its place in her list in the item's stead (`heldLineId`, as coin has; #2097).
   */
  key: string;
  itemId: string;
  name: string;
  /** A whole number of 1 or more (1 when the pack leaves it out). */
  qty: number;
  /**
   * The single pieces a send carries, when that isn't `qty` (KG-6, P-7; 07 items: "A `qty` counts bundles"): the line's
   * `units` (a whole number of 1 or more, which wins), else `qty` times the item's `bundle`. Left out when it is `qty`;
   * her row's words keep the pack's `qty` (`heldThingWords`).
   */
  pieces?: number;
  /** The single pieces still with her, once part of the stack went (#1672); left out while she has it all. */
  remaining?: number;
  /** The book's note ("On a cord at her neck"); null when none. */
  note: string | null;
  libraryEntryId: string | null;
  /**
   * The magic item's truth the line carries (F1's rest, #308: a held line's `magicItem`, as a treasure row's): its real
   * name, what it does and what the senses tell, the GM's like the person (the pack's `source` is not read). Present only
   * when the line gives a name and words; never part of a send. `sheet`: as its own sheet says it, rows and all (#2090).
   */
  magic?: { name: string; text: string; noticed: string; sheet: MagicOnSheet };
  /**
   * The plain name the book gives a magic item, where the line has its own words (`text`): it is sent under them, and her
   * row says them too (`name`), so the card, the Pack and the log say one name (#2075).
   */
  bookName?: string;
  /** Any other line's own words: how the thing looks as found (#2285), sent beside its item; her row says the item's name. */
  look?: string;
  /**
   * Her coin or a priced lump as a row of her sheet (EB4; `heldStates`): coin is sent as coin (`coins`, the setting's
   * keys only) and leaves her list once sent (sdq-1); a lump is a thing by its words (its `worth` the GM's, never sent as
   * coin) and stays as sent, as any thing. Left out for a thing of the packs.
   */
  treasure?: 'coin' | 'lump';
  /** Coin: what is sent, by the setting's coin keys (hard rule 8). */
  coins?: Record<string, number>;
  /** Coin: the words of what a send carries ("2 herons"), the setting's coins alone; its toast names them. */
  sends?: string;
  /**
   * Coin: the words of what a send leaves on her ("7 zz"), the keys the setting doesn't list; left out when there are
   * none. After a send her row reads them (#805 review finding 4's ⚑, ruled (a), 9 Dec 2026).
   */
  left?: string;
  /** A lump: what it is worth, the GM's alone (pg-1); null for a thing in words alone. */
  worth?: Record<string, number> | null;
  /** A lump: whether `worth` is each one's; left out for the lot's (`valueOf`, 07; `heldWorthWords` reads the two together). */
  valuedAs?: ThingRow['valuedAs'];
}

/** Her things, in the pack's order, and how many lines name an item no attached pack has (finding 6: never named). */
export interface PersonHolds {
  personId: string;
  things: HeldThing[];
  /** Her coin and lumps (EB1, `heldTreasureOf`), in the pack's order; never part of `missing`. */
  treasure: HeldTreasure[];
  missing: number;
}

/** Where a send put a held thing (`sentHeld`'s value). */
export interface HeldSend {
  to: string | null;
  placeId: string;
  eventId: string;
  seq: number;
}

export type HeldState = HeldThing & { sent: HeldSend | null };

/**
 * The crossed eye's spoken name where it marks GM-only words (a town place's GM line, tri-3). No visible text reads it
 * since fxl-2 (page 67, 67-4): the place page's pieces carry no label.
 */
export const GM_ONLY_LABEL = 'Only you see this.';

const isObject = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value);
const text = (value: unknown): string => (typeof value === 'string' ? value.trim() : '');
/** The bare item id of an `itemRef`, as a shop's stock line reads it: everything after the first ':'. */
const bare = (ref: string): string => {
  const at = ref.indexOf(':');
  return (at < 0 ? ref : ref.slice(at + 1)).trim();
};

/**
 * The first entry of each id, in the order given (the packs' order, `ranked`): a later pack's copy of the same entry
 * (the same id and the same `replaces`) is not a second claim on its old id, so the rename lookup still finds it (#417).
 */
function firstOfEach<T extends HoldsEntry>(entries: readonly T[]): T[] {
  const seen = new Set<string>();
  return entries.filter((e) => !seen.has(e.packEntryId) && !!seen.add(e.packEntryId));
}

/** The packs in the order they are searched: `first` (the place's or her own pack), then the campaign's order. */
function ranked<T extends { packId: string }>(entries: readonly T[], order: readonly string[], first: string | null): T[] {
  const packs = first ? [first, ...order.filter((p) => p !== first)] : [...order];
  const rank = (p: string) => (packs.indexOf(p) < 0 ? packs.length : packs.indexOf(p));
  return [...entries].sort((a, b) => rank(a.packId) - rank(b.packId));
}

/**
 * The person a piece names ("NPC: <id>") or a held key says, found as the database finds them (private.magic_key, #2114): in the
 * place's own pack first, by their id now or an old one (`replaces`); then by their id now, in the packs' order; then by
 * an old one. An old id that two people of one pack claim is nobody's there.
 */
export function personOf<T extends HoldsEntry>(entries: readonly T[], personId: string, order: readonly string[], placePack: string | null): T | null {
  const people = ranked(entries.filter((e) => e.kind === 'npc' && personId !== '' && idsOfEntry(e).includes(personId)), order, placePack);
  const now = (e: T) => e.packEntryId === personId;
  const inPack = (packId: string): T | undefined => {
    const there = people.filter((e) => e.packId === packId);
    return there.find(now) ?? (there.length === 1 ? there[0] : undefined);
  };
  const own = placePack === null ? undefined : inPack(placePack);
  return own ?? people.find(now) ?? people.map((e) => inPack(e.packId)).find((e) => e !== undefined) ?? null;
}

/** A held line that says nothing of its own but a note: no words, no magic item, and no count but the 1 that a line without one has. */
const isPlain = (line: Record<string, unknown>): boolean => !text(line.text) && line.magicItem === undefined && line.units === undefined && (line.qty ?? 1) === 1;

/**
 * What she carries (dg-10, dg-15): each `holds` line's item (`itemId` in her own pack only; `itemRef` with its pack
 * dropped, as a shop's stock line, found in her own pack first and then in the packs' order); `qty` a whole number of 1 or more, else 1 (the
 * checker warns), and the single pieces it sends (`pieces`, KG-6); the book's `note`. A line whose item no attached pack has,
 * or that names nothing, is counted. The same item twice on her is two things (#2097), but for a plain line (`isPlain`) that
 * repeats a plain one: that is one, the first line kept. A line in the hoard's shape is her coin or a lump, words alone
 * included (`treasure`, EB1), never counted. Null when she holds nothing.
 */
export function personHolds(person: HoldsEntry, entries: readonly HoldsEntry[], order: readonly string[]): PersonHolds | null {
  const lines = isObject(person.data) && Array.isArray(person.data.holds) ? person.data.holds : [];
  if (lines.length === 0) return null;
  // An `itemId` is in her own pack only (piece F); an `itemRef`'s item is searched in her pack, then the packs' order.
  // One copy of each item, the first in the order (#417): two packs carrying it don't hide its old id.
  const items = firstOfEach(
    ranked(
      entries.filter((e) => e.kind === 'item'),
      order,
      person.packId,
    ),
  );
  const own = items.filter((e) => e.packId === person.packId);
  const things: HeldThing[] = [];
  const treasure: HeldTreasure[] = [];
  // The keys of the items a plain line of hers names.
  const plain = new Set<string>();
  let missing = 0;
  for (const [index, line] of lines.entries()) {
    // Coin or a lump (AS-T4, EB1): read as such, never counted missing.
    const lump = heldTreasureOf(line, index, person.packEntryId);
    if (lump) {
      treasure.push(lump);
      continue;
    }
    const itemId = isObject(line) ? text(line.itemId) : '';
    const id = itemId || (isObject(line) ? bare(text(line.itemRef)) : '');
    const pool = itemId ? own : items;
    // Its own id first; else the item whose `replaces` names it (spec setting-format A-D12, #365). The key keeps the
    // line's id, so a send logged before the rename still marks it. The first line of an item has the item's key, as an
    // only line has, so what was given before #2097 still reads as given.
    const found = ofKindByRef(pool, 'item', id);
    const itemKey = found ? heldKey(person.packEntryId, id) : null;
    const key = itemKey && things.some((t) => t.key === itemKey) ? heldKey(person.packEntryId, heldLineId(index)) : itemKey;
    if (!found || !itemKey || !key) {
      missing += 1;
      continue;
    }
    if (isObject(line) && isPlain(line)) {
      if (plain.has(itemKey)) continue;
      plain.add(itemKey);
    }
    const note = isObject(line) ? plainLinks(text(line.note)) : '';
    const magic = isObject(line) ? heldMagicOf(line) : null;
    const said = isObject(line) ? plainLinks(text(line.text)) : '';
    const bookName = magic ? said : '';
    const bundle = isObject(found.data) && whole(found.data.bundle) && found.data.bundle > 1 ? found.data.bundle : 1;
    things.push({ key, itemId: id, name: bookName || text(found.name) || id, ...countsOf(isObject(line) ? line : {}, bundle), note: note || null, libraryEntryId: found.entryId ?? null, ...(magic ? { magic } : {}), ...(bookName ? { bookName } : said ? { look: said } : {}) });
  }
  return { personId: person.packEntryId, things, treasure, missing };
}

/**
 * Coin's words, in the setting's coin names and order ("240 herons", "0 herons": an amount at 0 kept as the pack wrote
 * it); a key the setting doesn't list as written ("7 zz"). '' when it names no amount.
 */
export function heldCoinWords(coins: Readonly<Record<string, number>>, denominations: readonly Denomination[]): string {
  const listed = denominations.filter((d) => Object.hasOwn(coins, d.key));
  const known = new Set(denominations.map((d) => d.key));
  return [
    ...listed.flatMap((d) => amountWords(d, coins[d.key]!) ?? []),
    ...Object.entries(coins)
      .filter(([key]) => !known.has(key))
      .map(([key, n]) => `${n.toLocaleString('en')} ${key}`),
  ].join(', ');
}

/** A priced lump's worth on its row (69-13 B): "Worth about 160 herons."; null when it names no coin. */
export const worthWords = (worth: Readonly<Record<string, number>> | null | undefined, denominations: readonly Denomination[]): string | null => {
  const said = worth ? priceWords(denominations, worth) : '';
  return said ? `Worth about ${said}` : null;
};

/** A held thing's price as a treasure row says it: the lot's, unless the pack says each one's. */
const priced = (thing: HeldThing) => ({ worth: thing.worth ?? null, valuedAs: thing.valuedAs ?? ('lot' as const), qty: thing.qty, pieces: thing.pieces });

/** A lump's worth on its row, for what she still has of it (`leftWorth`); null when it names no coin or isn't known. */
export function heldWorthWords(thing: HeldThing, denominations: readonly Denomination[]): string | null {
  return worthWords(leftWorth(priced(thing), thing.remaining ?? heldPieces(thing), denominations), denominations);
}

/** What `n` picked of a lump of hers are worth ("150 herons"; #2384); null where one's worth is not known. */
export function heldSomeWorth(thing: HeldThing, n: number, denominations: readonly Denomination[]): string | null {
  const worth = pickedWorth(priced(thing), n, denominations);
  return (worth && priceWords(denominations, worth)) || null;
}

/** Coin or a lump as a row of her sheet: a thing by its words, no library entry; coin is one thing. */
function treasureThing(t: HeldTreasure, denominations: readonly Denomination[]): HeldThing {
  if (t.kind === 'lump') {
    // A thing by its words (sitting B, Francis, 8 Dec): the line's text, else its note, else its worth.
    const name = t.text || t.note || (t.worth ? priceWords(denominations, t.worth) : '');
    return { key: t.key, itemId: t.lineId, name, qty: t.qty ?? 1, ...(t.pieces !== undefined ? { pieces: t.pieces } : {}), note: t.text ? t.note : null, libraryEntryId: null, ...(t.magic ? { magic: t.magic } : {}), treasure: 'lump', worth: t.worth, ...(t.valuedAs ? { valuedAs: t.valuedAs } : {}) };
  }
  const all = t.coins ?? {};
  // Only the setting's coins are sent (the database refuses any other); with no coins read, as written.
  const coins = denominations.length > 0 ? Object.fromEntries(Object.entries(all).filter(([key]) => denominations.some((d) => d.key === key))) : { ...all };
  const said = heldCoinWords(all, denominations);
  const name = said || t.text || 'No coin';
  // The line's own words under the amount when they say more (07 AS-T4: "A strongbox of herons and some rings").
  const note = t.note ?? (t.text && t.text !== name ? t.text : null);
  // What a send can't carry: the keys the setting doesn't list (with no coins read, it carries them all).
  const left = denominations.length > 0 ? heldCoinWords(Object.fromEntries(Object.entries(all).filter(([key]) => !Object.hasOwn(coins, key))), denominations) : '';
  return { key: t.key, itemId: t.lineId, name, qty: 1, note, libraryEntryId: null, treasure: 'coin', coins, sends: heldCoinWords(coins, denominations) || name, ...(left ? { left } : {}) };
}

/**
 * Each of her things, held or sent (`sent`: `sentHeld` of the GM's log, every place's sends), then her coin and
 * lumps (EB4) in the pack's order. Coin once sent leaves her list (sdq-1): it is not returned, here or "Sent before";
 * but coin the send could not carry (a key the setting doesn't list) stays, a row of what is left ("7 zz"), with no
 * "Sent to" line (#805 review finding 4's ⚑, ruled (a), 9 Dec 2026). A lump stays as a sent thing does.
 * `counted` says what is still with her (`leftOf`, #1672): part of a stack gone, the rest is still hers to give; the last of
 * it given to someone outside the party, it leaves her list, since the app tracks it no further.
 */
export function heldStates(holds: PersonHolds, sent: ReadonlyMap<string, HeldSend>, denominations: readonly Denomination[] = [], counted?: Take): HeldState[] {
  // Without a count, a row that was sent went whole.
  const left: Take = counted ?? ((units) => (sent.has(units.key) ? 0 : units.of));
  const stateOf = (thing: HeldThing): HeldState[] => {
    const of = heldPieces(thing);
    const now = left({ key: thing.key, qty: of, of });
    if (now <= 0) return sent.has(thing.key) ? [{ ...thing, sent: sent.get(thing.key)! }] : [];
    return [{ ...thing, ...(now < of ? { remaining: now } : {}), sent: null }];
  };
  const things = holds.things.flatMap(stateOf);
  const treasure: HeldState[] = (holds.treasure ?? []).flatMap((t) => {
    const thing = treasureThing(t, denominations);
    if (t.kind !== 'coin') return thing.name ? stateOf(thing) : [];
    const units = heldCoinUnits(thing);
    const now = units.map((u) => ({ ...u, qty: left(u) }));
    const went = units.length > 0 ? now.every((u) => u.qty <= 0) : sent.has(t.key);
    if (!went && now.some((u) => u.qty < u.of)) {
      const words = heldCoinWords(Object.fromEntries(now.filter((u) => u.qty > 0).map((u) => [u.coin!, u.qty])), denominations);
      return [{ ...thing, name: [words, thing.left].filter(Boolean).join(', '), sends: words, remaining: now.reduce((n, u) => n + u.qty, 0), sent: null }];
    }
    if (went) return thing.left ? [{ ...thing, name: thing.left, coins: {}, sends: thing.left, sent: null }] : [];
    return thing.name ? [{ ...thing, sent: null }] : [];
  });
  return [...things, ...treasure];
}

/**
 * Her things (`heldStates`) with a line for each part sent of a stack, its count that send's, so each can be taken back.
 * A stack she still has some of keeps its row; one gone in more than one send, or part sent and the rest given outside the
 * party or destroyed, has the sends' lines in place of its own.
 * Coin once sent has no line (sdq-1). Each line's key is its own; `sends`: the GM's log, oldest first (`liveSends`).
 */
export function withPartSends(states: readonly HeldState[], sends: readonly LiveSend[]): HeldState[] {
  const kept: HeldState[] = [];
  const parts: HeldState[] = [];
  for (const thing of states) {
    const went = thing.treasure === 'coin' ? [] : sends.flatMap((send) => send.units.filter((u) => u.key === thing.key).map(({ qty }) => ({ send, qty })));
    const lines = went.map(({ send: { to, placeId, eventId, seq }, qty }): HeldState => ({ ...thing, key: `${thing.key} ${eventId}`, remaining: qty, sent: { to, placeId, eventId, seq } }));
    // Gone in one send, its own line says it; so it does when a send has no count of its own (it took the stack whole).
    const uncounted = sends.some((send) => send.rows.includes(thing.key) && !send.units.some((u) => u.key === thing.key));
    const goneInParts = thing.sent !== null && !uncounted && (went.length > 1 || went.some((w) => w.qty < heldPieces(thing)));
    if (!goneInParts) kept.push(thing);
    if (goneInParts || (thing.sent === null && thing.remaining !== undefined)) parts.push(...lines);
  }
  return [...kept, ...parts];
}

/** Whether she carries anything her sheet lists: a thing of the packs, coin or a priced lump. */
export const carriesAnything = (holds: PersonHolds): boolean => holds.things.length > 0 || (holds.treasure ?? []).length > 0;

/** A thing's words, as its row names it: "Oil flask ×999", or the name alone for one. */
export function heldThingWords(thing: Pick<HeldThing, 'name' | 'qty' | 'remaining' | 'treasure'>): string {
  const count = thing.treasure === 'coin' ? 1 : (thing.remaining ?? thing.qty);
  return count > 1 ? `${thing.name} ×${count}` : thing.name;
}

/** How many single pieces a thing of hers is in all (KG-6). */
export const heldPieces = (thing: Pick<HeldThing, 'qty' | 'pieces'>): number => thing.pieces ?? thing.qty;

/** Her coin as counts, one for each coin of the row; a coin at 0 has none. */
export const heldCoinUnits = (thing: Pick<HeldThing, 'key' | 'coins'>): RowUnits[] =>
  Object.entries(thing.coins ?? {}).flatMap(([coin, n]) => (n > 0 ? [{ key: thing.key, coin, qty: n, of: n }] : []));

/** "A string of rings" reads "a string of rings" inside a list; any other first word is kept as written. */
export const lowerArticle = (words: string): string => (/^(A|An|The|Some) /.test(words) ? words[0]!.toLowerCase() + words.slice(1) : words);

const whom = (to: string | null, nameOf: (id: string) => string): string => (to === null ? 'the party stash' : nameOf(to));

/** A row sent from here (page 50): "Sent to Wren." or "Sent to the party stash.". */
export const sentHereWords = (to: string | null, nameOf: (id: string) => string): string => `Sent to ${whom(to, nameOf)}.`;

/** A thing sent at another place (dg-12): "Sent before: Warden’s lantern, to Wren, at 4. The Customs Shed.". */
export const sentBeforeWords = (thing: Pick<HeldThing, 'name' | 'qty'>, to: string | null, nameOf: (id: string) => string, placeName: string | null): string =>
  `Sent before: ${heldThingWords(thing)}, to ${whom(to, nameOf)}${placeName ? `, at ${placeName}` : ''}.`;

/**
 * A thing sent at another place, on its own sheet (sb4-13, #228): "Sent to Wren at 4. The Customs Shed, turn 3."; the
 * stash as her rows say it, "Sent to the party stash at …"; the place left out when it couldn't be read, the turn when
 * there is none to name (`sharedStep`).
 */
export const sentThereWords = (to: string | null, nameOf: (id: string) => string, placeName: string | null, step: string | null): string =>
  `Sent to ${whom(to, nameOf)}${placeName ? ` at ${placeName}` : ''}${step ? `, ${step}` : ''}.`;

/** The send's toast (page 50): "Warden’s lantern sent to Wren.". */
export const heldSentWords = (thing: Pick<HeldThing, 'name' | 'qty' | 'remaining' | 'treasure'>, to: string | null, nameOf: (id: string) => string): string =>
  `${capitalised(heldThingWords(thing))} sent to ${whom(to, nameOf)}.`;

/** Take it back's toast, as TR1's, the name as the pack writes it (sb4-12, #228): "Taken back from Wren: Warden’s lantern.". */
export const heldTakenBackWords = (thing: Pick<HeldThing, 'name' | 'qty'>, to: string | null, nameOf: (id: string) => string): string =>
  `Taken back from ${whom(to, nameOf)}: ${heldThingWords(thing)}.`;

/**
 * Her piece's line when the GM's log can't be read and nothing was read before (#197's review S1): no send is offered.
 * It names her (dgc-14, #228): "Couldn't read what Mother Sedge carries. Check your connection and try again.".
 */
export const carriesUnreadWords = (name: string): string => `Couldn't read what ${name} carries. Check your connection and try again.`;

/**
 * The quiet line for things no attached pack has (finding 6, no id), naming her (dgc-14, sb4-11; #228): "One thing
 * Mother Sedge carries isn’t in your packs.", "3 things Mother Sedge carries aren’t in your packs."; null when none.
 */
export const missingWords = (count: number, name: string): string | null =>
  count <= 0 ? null : count === 1 ? `One thing ${name} carries isn’t in your packs.` : `${count} things ${name} carries aren’t in your packs.`;
