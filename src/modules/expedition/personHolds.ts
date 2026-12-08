// dec5-gaps piece F (#192; G-228, dg-10 to dg-16, dg-19; page 50, approved by Francis 2026-11-28 with findings 1, 5
// and 6): what a person carries. Her pack lists it (`npcs[].holds`, 07 §5); the importer keeps it on her library entry,
// which is GM-only (kind `npc`), so it never reaches a player. What she still holds is read from the GM's log at every
// place (`sentHeld`, piece E; dg-12's technical pick), never stored. Pure: no database, no screen.
import { capitalised } from '../../core/chargeUnit.ts';
import { resolveReplaced } from '../library/stack.ts';
import { heldKey } from './findSend.ts';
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
  /** The book's note ("On a cord at her neck"); null when none. */
  note: string | null;
  libraryEntryId: string | null;
  /**
   * The magic item's truth the line carries (F1's rest, #308: a held line's `magicItem`, as a treasure row's): its real
   * name, what it does and what the senses tell, the GM's like the person (the pack's `source` is not read). Present only
   * when the line gives a name and words; never part of a send.
   */
  magic?: { name: string; text: string; noticed: string };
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

/** The item an old id names now (`resolveReplaced`), in this pool only; an item whose data isn't an object replaces nothing. */
function renamed<T extends HoldsEntry>(pool: readonly T[], id: string): T | undefined {
  const found = resolveReplaced(pool.map((entry) => ({ entry, kind: entry.kind, packEntryId: entry.packEntryId, data: isObject(entry.data) ? entry.data : {} })), 'item', id);
  return found?.entry;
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
  return ranked(entries.filter((e) => e.kind === 'npc' && e.packEntryId === personId), order, placePack)[0] ?? null;
}

/**
 * What she carries (dg-10, dg-15): each `holds` line's item (`itemId` in her own pack only; `itemRef` with its pack
 * dropped, as a shop's stock line, found in her own pack first and then in the packs' order); `qty` a whole number of 1 or more, else 1 (the
 * checker warns); the book's `note`. A line whose item no attached pack has, or that names none, is counted. The same
 * item twice on her is one thing, the first line kept. A line in the hoard's shape is her coin or a priced lump
 * (`treasure`, EB1), never counted. Null when she holds nothing.
 */
export function personHolds(person: HoldsEntry, entries: readonly HoldsEntry[], order: readonly string[]): PersonHolds | null {
  const lines = isObject(person.data) && Array.isArray(person.data.holds) ? person.data.holds : [];
  if (lines.length === 0) return null;
  // An `itemId` is in her own pack only (piece F); an `itemRef`'s item is searched in her pack, then the packs' order.
  const items = ranked(
    entries.filter((e) => e.kind === 'item'),
    order,
    person.packId,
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
    const found = id ? (pool.find((e) => e.packEntryId === id) ?? renamed(pool, id)) : undefined;
    const key = found ? heldKey(person.packEntryId, id) : null;
    if (!found || !key) {
      missing += 1;
      continue;
    }
    if (things.some((t) => t.key === key)) continue;
    const qty = isObject(line) && Number.isInteger(line.qty) && (line.qty as number) >= 1 ? (line.qty as number) : 1;
    const note = isObject(line) ? text(line.note) : '';
    const magic = isObject(line) ? magicItemOf(line) : null;
    things.push({ key, itemId: id, name: text(found.name) || id, qty, note: note || null, libraryEntryId: found.entryId ?? null, ...(magic ? { magic } : {}) });
  }
  return { personId: person.packEntryId, things, treasure, missing };
}

/** Each of her things, held or sent (`sent`: `sentHeld` of the GM's log, every place's sends). */
export function heldStates(holds: PersonHolds, sent: ReadonlyMap<string, HeldSend>): HeldState[] {
  return holds.things.map((thing) => ({ ...thing, sent: sent.get(thing.key) ?? null }));
}

/** A thing's words, as its row names it: "Oil flask ×999", or the name alone for one. */
export const heldThingWords = (thing: Pick<HeldThing, 'name' | 'qty'>): string => (thing.qty > 1 ? `${thing.name} ×${thing.qty}` : thing.name);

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
  return { lead: 'Carries:', rest: [`${held.map((s) => heldThingWords(s)).join(', ')}.`, ...sent].join(' ') };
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
