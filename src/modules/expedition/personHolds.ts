// dec5-gaps piece F (#192; G-228, dg-10 to dg-16, dg-19; page 50, approved by Francis 2026-11-28 with findings 1, 5
// and 6): what a person carries. Her pack lists it (`npcs[].holds`, 07 §5); the importer keeps it on her library entry,
// which is GM-only (kind `npc`), so it never reaches a player. What she still holds is read from the GM's log at every
// place (`sentHeld`, piece E; dg-12's technical pick), never stored. Pure: no database, no screen.
import { capitalised } from '../../core/chargeUnit.ts';
import { amountWords, priceWords, type Denomination } from '../inventory/coinWords.ts';
import { ofKindByRef } from '../library/stack.ts';
import { coinUnits, heldKey, type FindThing } from './findSend.ts';
import { ALL, taken, type SentRow, type Take } from './hoardUnits.ts';
import { magicItemOf } from './placeFromPack.ts';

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
  /** Its held key in the log (`heldKey`): the person's id and the item's bare id. */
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
  /** The book's note ("On a cord at her neck"); null when none. */
  note: string | null;
  libraryEntryId: string | null;
  /**
   * The magic item's truth the line carries (F1's rest, #308: a held line's `magicItem`, as a treasure row's): its real
   * name, what it does and what the senses tell, the GM's like the person (the pack's `source` is not read). Present only
   * when the line gives a name and words; never part of a send.
   */
  magic?: { name: string; text: string; noticed: string };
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
  /** A lump: what it is worth, the GM's alone (pg-1). */
  worth?: Record<string, number> | null;
}

/**
 * Coin or a priced lump she carries (07 AS-T4, G-290; EB1): a held line in the hoard's shape, with no `itemId` or
 * `itemRef`. Coin when it gives `coins`; a priced lump when it gives a `value` and no `coins`. Never counted missing.
 */
export interface HeldTreasure {
  kind: 'coin' | 'lump';
  /**
   * Its held key in the log (`heldKey`): the person's id and `lineId`, so a send (EB4) can name it as a thing's key does.
   * Stable while the pack's lines keep their order; never a row id.
   */
  key: string;
  /** Its id from the pack: its place in her `holds` list, counted from 1 ("holds-3"). */
  lineId: string;
  /** The line's words as written, trimmed; '' when none. */
  text: string;
  /** The book's note; null when none. */
  note: string | null;
  /** Coin: its whole amounts by coin key, as written (hard rule 8; an amount that isn't whole is left out). Null for a lump. */
  coins: Record<string, number> | null;
  /** What it is worth (`value`), the GM's alone (pg-1): whole amounts by coin key; null when none. */
  worth: Record<string, number> | null;
}

/** Her things, in the pack's order, and how many lines name an item no attached pack has (finding 6: never named). */
export interface PersonHolds {
  personId: string;
  things: HeldThing[];
  /** Her coin and priced lumps (EB1, `heldTreasureOf`), in the pack's order; never part of `missing`. */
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

const whole = (value: unknown): value is number => typeof value === 'number' && Number.isInteger(value) && value >= 0;
/** A coin map's whole amounts, by key; null when it gives none. */
function amountsOf(value: unknown): Record<string, number> | null {
  if (!isObject(value)) return null;
  const out = Object.fromEntries(Object.entries(value).filter(([, n]) => whole(n)));
  return Object.keys(out).length > 0 ? (out as Record<string, number>) : null;
}

/** A held line's id from the pack (EB1): its place in her `holds` list, counted from 1. */
export const heldLineId = (index: number): string => `holds-${index + 1}`;

/**
 * A held line as coin or a priced lump (07 AS-T4; EB1), or null when it is neither: a line naming an item (`itemId`,
 * `itemRef`), or one with no `coins` object and no `value` object. `index` is its place in her list; `personId` her id.
 */
export function heldTreasureOf(line: unknown, index: number, personId: string): HeldTreasure | null {
  if (!isObject(line) || text(line.itemId) || text(line.itemRef)) return null;
  const hasCoins = isObject(line.coins);
  if (!hasCoins && !isObject(line.value)) return null;
  const lineId = heldLineId(index);
  const key = heldKey(personId, lineId);
  if (!key) return null;
  return { kind: hasCoins ? 'coin' : 'lump', key, lineId, text: text(line.text), note: text(line.note) || null, coins: hasCoins ? (amountsOf(line.coins) ?? {}) : null, worth: amountsOf(line.value) };
}

/** The person a piece names ("NPC: <id>"), found by her pack id in the place's own pack first, then the packs' order. */
export function personOf<T extends HoldsEntry>(entries: readonly T[], personId: string, order: readonly string[], placePack: string | null): T | null {
  // Her own id or an old one (`replaces`, arch2-7), the place's own pack's copy first.
  return ofKindByRef(firstOfEach(ranked(entries.filter((e) => e.kind === 'npc'), order, placePack)), 'npc', personId) ?? null;
}

/**
 * What she carries (dg-10, dg-15): each `holds` line's item (`itemId` in her own pack only; `itemRef` with its pack
 * dropped, as a shop's stock line, found in her own pack first and then in the packs' order); `qty` a whole number of 1 or more, else 1 (the
 * checker warns), and the single pieces it sends (`pieces`, KG-6); the book's `note`. A line whose item no attached pack has, or that names none, is counted. The same
 * item twice on her is one thing, the first line kept. A line in the hoard's shape is her coin or a priced lump
 * (`treasure`, EB1), never counted. Null when she holds nothing.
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
  let missing = 0;
  for (const [index, line] of lines.entries()) {
    // Coin or a priced lump (AS-T4, EB1): read as such, never counted missing.
    const lump = heldTreasureOf(line, index, person.packEntryId);
    if (lump) {
      treasure.push(lump);
      continue;
    }
    const itemId = isObject(line) ? text(line.itemId) : '';
    const id = itemId || (isObject(line) ? bare(text(line.itemRef)) : '');
    const pool = itemId ? own : items;
    // Its own id first; else the item whose `replaces` names it (spec setting-format A-D12, #365). The key keeps the
    // line's id, so a send logged before the rename still marks it.
    const found = ofKindByRef(pool, 'item', id);
    const key = found ? heldKey(person.packEntryId, id) : null;
    if (!found || !key) {
      missing += 1;
      continue;
    }
    if (things.some((t) => t.key === key)) continue;
    const qty = isObject(line) && Number.isInteger(line.qty) && (line.qty as number) >= 1 ? (line.qty as number) : 1;
    const note = isObject(line) ? text(line.note) : '';
    const magic = isObject(line) ? magicItemOf(line) : null;
    // KG-6 (P-7): `units` are single pieces and win; else `qty` counts whole bundles of the item.
    const units = isObject(line) && whole(line.units) && line.units >= 1 ? line.units : null;
    const bundle = isObject(found.data) && whole(found.data.bundle) && found.data.bundle > 1 ? found.data.bundle : 1;
    const pieces = units ?? qty * bundle;
    things.push({ key, itemId: id, name: text(found.name) || id, qty, ...(pieces !== qty ? { pieces } : {}), note: note || null, libraryEntryId: found.entryId ?? null, ...(magic ? { magic } : {}) });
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

/** Coin or a lump as a row of her sheet: a thing by its words, qty 1, no library entry. */
function treasureThing(t: HeldTreasure, denominations: readonly Denomination[]): HeldThing {
  if (t.kind === 'lump') {
    // A thing by its words (sitting B, Francis, 8 Dec): the line's text, else its note, else its worth.
    const name = t.text || t.note || (t.worth ? priceWords(denominations, t.worth) : '');
    return { key: t.key, itemId: t.lineId, name, qty: 1, note: t.text ? t.note : null, libraryEntryId: null, treasure: 'lump', worth: t.worth };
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
 * Each of her things, held or sent (`sent`: `sentHeld` of the GM's log, every place's sends), then her coin and priced
 * lumps (EB4) in the pack's order. Coin once sent leaves her list (sdq-1): it is not returned, here or "Sent before";
 * but coin the send could not carry (a key the setting doesn't list) stays, a row of what is left ("7 zz"), with no
 * "Sent to" line (#805 review finding 4's ⚑, ruled (a), 9 Dec 2026). A lump stays as a sent thing does.
 */
export function heldStates(holds: PersonHolds, sent: ReadonlyMap<string, HeldSend>, denominations: readonly Denomination[] = []): HeldState[] {
  const things: HeldState[] = holds.things.map((thing) => ({ ...thing, sent: sent.get(thing.key) ?? null }));
  const treasure: HeldState[] = (holds.treasure ?? []).flatMap((t) => {
    const went = sent.get(t.key) ?? null;
    const thing = treasureThing(t, denominations);
    if (t.kind === 'coin' && went) return thing.left ? [{ ...thing, name: thing.left, coins: {}, sends: thing.left, sent: null }] : [];
    return thing.name ? [{ ...thing, sent: went }] : [];
  });
  return [...things, ...treasure];
}

/** Whether she carries anything her sheet lists: a thing of the packs, coin or a priced lump. */
export const carriesAnything = (holds: PersonHolds): boolean => holds.things.length > 0 || (holds.treasure ?? []).length > 0;

/** A thing's words, as its row names it: "Oil flask ×999", or the name alone for one. */
export const heldThingWords = (thing: Pick<HeldThing, 'name' | 'qty'>): string => (thing.qty > 1 ? `${thing.name} ×${thing.qty}` : thing.name);

/** "A string of rings" reads "a string of rings" inside a list; any other first word is kept as written. */
const lowerArticle = (words: string): string => (/^(A|An|The|Some) /.test(words) ? words[0]!.toLowerCase() + words.slice(1) : words);

const whom = (to: string | null, nameOf: (id: string) => string): string => (to === null ? 'the party stash' : nameOf(to));

/**
 * The Carries line on her piece (dg-10, dg-12; page 50): "Carries: Warden’s lantern, Iron key.", each name as the pack
 * writes it (dgc-6, #228); a thing sent follows as its own sentence, "Carries: Iron key. Warden’s lantern sent to
 * Wren."; everything sent, "Carries nothing now.". `lead` is the bold word.
 */
export function carriesWords(states: readonly HeldState[], nameOf: (id: string) => string): { lead: string; rest: string } {
  const held = states.filter((s) => s.sent === null);
  if (held.length === 0) return { lead: 'Carries', rest: 'nothing now.' };
  const sent = states.flatMap((s) => (s.sent ? [`${capitalised(heldThingWords(s))} sent to ${whom(s.sent.to, nameOf)}.`] : []));
  // A lump's words read on in the list ("…, 240 herons, a string of rings."; 74-C3); a thing keeps the pack's capitals.
  const inList = (s: HeldState, at: number) => (s.treasure === 'lump' && at > 0 ? lowerArticle(heldThingWords(s)) : heldThingWords(s));
  return { lead: 'Carries:', rest: [`${held.map(inList).join(', ')}.`, ...sent].join(' ') };
}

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
export const heldSentWords = (thing: Pick<HeldThing, 'name' | 'qty'>, to: string | null, nameOf: (id: string) => string): string =>
  `${capitalised(heldThingWords(thing))} sent to ${whom(to, nameOf)}.`;

/**
 * Coin's send toast, as a find's (74-C1, 74-C2): "Sent to Wren: 240 herons." or "Put in the party stash: 240 herons.";
 * it names what the send carries (`sends`), never a coin the setting doesn't list, which stays unsent.
 */
export const heldCoinSentWords = (coin: Pick<HeldThing, 'name' | 'sends'>, to: string | null, nameOf: (id: string) => string): string =>
  `${to === null ? 'Put in the party stash' : `Sent to ${nameOf(to)}`}: ${coin.sends ?? coin.name}.`;

/** Take it back's toast, as TR1's, the name as the pack writes it (sb4-12, #228): "Taken back from Wren: Warden’s lantern.". */
export const heldTakenBackWords = (thing: Pick<HeldThing, 'name' | 'qty'>, to: string | null, nameOf: (id: string) => string): string =>
  `Taken back from ${whom(to, nameOf)}: ${heldThingWords(thing)}.`;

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
 * its words, its worth never sent; and the rows' held keys for the log. Pure.
 */
export function heldSendOf(rows: readonly HeldThing[], take: Take = ALL): { things: FindThing[]; coins: Record<string, number>; rows: SentRow[] } {
  const things: FindThing[] = [];
  const coins: Record<string, number> = {};
  const sent: SentRow[] = [];
  for (const row of rows) {
    if (row.treasure === 'coin') sent.push(...coinUnits(row.key, row.coins ?? {}, coins, take));
    else {
      // In single pieces (KG-6, P-7): a bundle's `qty` times its `bundle`, or the line's `units`.
      const of = row.pieces ?? row.qty;
      const units = taken({ key: row.key, qty: of, of }, take);
      if (!units) continue;
      things.push(row.libraryEntryId ? { libraryEntryId: row.libraryEntryId, qty: units.qty } : { name: row.name, qty: units.qty });
      sent.push(units);
    }
  }
  return { things, coins, rows: sent };
}

/** What Send all carries, said once on the Send step (PK5): "Warden’s lantern, Iron key, 240 herons", as her rows name them. */
export const heldSendAllWords = (rows: readonly Pick<HeldThing, 'name' | 'qty' | 'treasure' | 'sends'>[]): string =>
  rows.map((r) => (r.treasure === 'coin' ? (r.sends ?? r.name) : heldThingWords(r))).join(', ');

/** Send all's toast, as a find's (PK5b): "Sent to Wren: Warden’s lantern, Iron key, 240 herons." or "Put in the party stash: …". */
export const heldAllSentWords = (rows: readonly Pick<HeldThing, 'name' | 'qty' | 'treasure' | 'sends'>[], to: string | null, nameOf: (id: string) => string): string =>
  `${to === null ? 'Put in the party stash' : `Sent to ${nameOf(to)}`}: ${heldSendAllWords(rows)}.`;

/** That sheet's line, in place of where it goes: "The setting has no such coin, so it can’t be sent.". */
export const CANNOT_SEND_COIN_WORDS = 'The setting has no such coin, so it can’t be sent.';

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
