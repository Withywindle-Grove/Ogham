// K16b: the GM sends a find (docs/plans/dec-6-the-whole-pack-tab.md, row K16; ruling pk-12, 2026-11-14, Francis: "When
// you send a find from a hoard, one action adds the things and the coin together, and your Undo takes both back in one
// step"; pk-1, pk-2, pu-9). The command and its Undo run the database's functions
// (supabase/migrations/20261115090000_dec_6_k16b_send_find.sql): public.give_find writes the whole send in one request,
// every line `find.give` with an ids-only reason (K28's shape, read by src/core/events.ts): the party's lines name who
// it went to, and one GM-only line also the place and the hoard rows (rp-4). public.undo_find takes it all back, once,
// while nothing it made has changed since, with the knowledge of an item it taught (uf-2). No screen: the sheets are K16c.
import { defineCommand, fromError, isGm, isMember, ok, failed, type CommandResult } from '../../core/commands.ts';
import type { Json } from '../../core/database.types.ts';
import { loadTargetEvents, type LogEvent } from '../../core/events.ts';
import type { Db } from '../../core/supabase.ts';
import { secondsAt } from '../inventory/stashHistory.ts';
import { thingPieces, type Coins, type HoardRow } from './hoard.ts';
import { giveFindSentence, undoFindSentence } from './findLog.ts';
import { ALL, destroyTreasure, giveOutside, storedName, taken, unitKey, type DestroyedUnits, type GoneUnits, type RowUnits, type SentRow, type Take } from './hoardUnits.ts';

/**
 * One thing to send: an item of the setting rules by its library entry, or a one-off by its words. A magic item that is
 * one of the setting's goes with the plain name the book gives it (#2075), so it arrives under that name; the database
 * leaves the name out when the item starts unidentified.
 */
export type FindThing = ({ libraryEntryId: string; name?: string; qty: number } | { name: string; qty: number }) & { from?: ReadFrom & { row: string } };

/**
 * The pack a sheet's rows were read from, and its version then (`packs.content_rev`). Each thing of a send says it with its
 * row's key (`from`), so the database writes down which magic item it was, or nothing if the pack changed since (#2113).
 */
export interface ReadFrom {
  pack: string;
  rev: number;
}

/** A thing with its row and where that was read; as it is when that isn't known. */
export const readAt = (thing: FindThing, row: string, from: ReadFrom | null | undefined): FindThing => (from ? { ...thing, from: { row, pack: from.pack, rev: from.rev } } : thing);

/** A thing of the setting as a send carries it; `bookName`: the book's plain name of a magic item, null for any other. */
export function settingThing(libraryEntryId: string, bookName: string | null, qty: number): FindThing {
  const name = bookName && storedName(bookName);
  return name ? { libraryEntryId, name, qty } : { libraryEntryId, qty };
}

/** A hoard row's key in the log ("2:thing", "0:coin"): where it sits in the place's treasure list, and which row. */
export const rowKey = (row: Pick<HoardRow, 'entry' | 'kind'>): string => `${row.entry}:${row.kind}`;

/** A pack id, as a held key may carry it (the database's check, 20261128160000_dec5_e_held_send.sql). */
const PACK_ID = /^[a-z0-9][a-z0-9_.-]{0,79}$/;

/**
 * A held thing's key in the log (dec5-gaps E, #189; dg-12): "held:<the person's pack id>:<the item's id>", the person
 * as a piece names her ("NPC: <id>") and the item's bare id (a `holds` line's `itemRef` loses its pack, as a shop's
 * stock line does). Pack ids, not row ids, so what she gave stays given after her pack is updated or imported again.
 * Null when either id isn't a pack id (the server would refuse the send).
 */
export function heldKey(personId: string, item: string): string | null {
  const at = item.indexOf(':');
  const bare = (at < 0 ? item : item.slice(at + 1)).trim();
  const person = personId.trim();
  return PACK_ID.test(person) && PACK_ID.test(bare) ? `held:${person}:${bare}` : null;
}

/** The person and the item a held key names; null for a hoard row's key or anything else. */
export function heldOfKey(key: string): { personId: string; itemId: string } | null {
  const parts = key.split(':');
  if (parts.length !== 3 || parts[0] !== 'held' || !PACK_ID.test(parts[1]!) || !PACK_ID.test(parts[2]!)) return null;
  return { personId: parts[1]!, itemId: parts[2]! };
}

/**
 * What the chosen rows send: each thing row a thing (a known item by its library entry, from `libraryIds`, the pack's
 * item id to the campaign's library entry id; else a one-off by its words, never dropped) in single pieces (KG-6), every coin row's coins added
 * together (a row read under pk-11 sends the coin it is read as, its `coins`), and the rows with their units for the
 * log. `take` says how many units of each go (M5, #1659): all of them unless said; `leftOf` for all that is left. A row
 * none of which goes is left out. `keyOf` is a row's key in the log (`stacksLeft` takes the same); `fromOf` where the row was
 * read (`ReadFrom`).
 */
export function sendOf(rows: readonly HoardRow[], libraryIds: ReadonlyMap<string, string>, take: Take = ALL, keyOf: (row: HoardRow) => string = rowKey, fromOf: (row: HoardRow) => ReadFrom | null = () => null): { things: FindThing[]; coins: Coins; rows: SentRow[] } {
  const things: FindThing[] = [];
  const coins: Coins = {};
  const sent: SentRow[] = [];
  for (const row of rows) {
    if (row.kind === 'thing') {
      const entry = row.itemId ? libraryIds.get(row.itemId) : undefined;
      // As many single pieces as the pack counts (B15, p2p-28, b15f-1; KG-6, P-7: a bundle's `qty` times its `bundle`, or
      // its `units`); a magic item goes under its plain words, never its real name.
      const of = thingPieces(row);
      const units = taken({ key: keyOf(row), qty: of, of }, take);
      if (!units) continue;
      things.push(readAt(entry ? settingThing(entry, row.magic ? row.text : null, units.qty) : { name: row.text, qty: units.qty }, units.key, fromOf(row)));
      sent.push(units);
    } else sent.push(...coinUnits(keyOf(row), row.coins, coins, take));
  }
  return { things, coins, rows: sent };
}

/** A coin row's units, one count for each coin it holds, added to `coins` as they go; its key alone when it holds none. */
export function coinUnits(key: string, held: Coins, coins: Coins, take: Take): SentRow[] {
  const all = Object.entries(held).filter(([, n]) => n > 0);
  if (all.length === 0) return [key];
  return all.flatMap(([coin, n]) => {
    const units = taken({ key, coin, qty: n, of: n }, take);
    if (units) coins[coin] = (coins[coin] ?? 0) + units.qty;
    return units ? [units] : [];
  });
}

/** The send: to a character, a hireling or an animal companion (`to`, its id; an animal takes no coin) or, with `to` null, the party stash. */
export interface GiveFindInput {
  campaignId: string;
  to: string | null;
  placeId: string;
  things: FindThing[];
  coins: Coins;
  rows: readonly SentRow[];
  /**
   * B15 (page 30, HM3's pick): each thing whose magic item's piece is revealed (shown to some group, not undone) arrives
   * named, whichever group's card it is sent from (the local review of #10). `thing` is its place among `things`; the
   * new line is named (public.name_item_truth, which shows nothing) in the same request, so the send's own Undo still
   * takes everything back. Every such thing in the send, not only the first (the local review of #1101).
   */
  named?: readonly { piece: string; thing: number }[] | null;
}

/**
 * What a send answers: its first log line (for its Undo), and whether a thing meant to arrive named arrived plain
 * (`notNamed`: the send stands, with its Undo, and the GM's eye on the piece names it; the review of #1101).
 */
export interface GiveFindResult {
  eventId: string;
  notNamed: boolean;
}

/** The words for a send whose magic item arrived plain: no database message, only what to do (docs/06 words guide). */
export const NOT_NAMED_WORDS = "The magic item arrived under its plain name. Tap its eye again.";

/**
 * The most single pieces of one thing a send carries: public.give_find refuses a thing of more
 * (supabase/migrations/20261128160000_dec5_e_held_send.sql, `amount::integer > 100000`). A bundle counted out in pieces
 * (KG-6, `thingPieces`) can pass it, so the app says so before the request (Francis, sitting C, 12 Dec 2026, #966).
 */
export const MAX_SEND_PIECES = 100_000;

/** The words for a send with a thing over the cap: that it is too many, and how many one send carries (docs/06 words). */
export const TOO_MANY_WORDS = `Too many to send: one send carries at most ${MAX_SEND_PIECES.toLocaleString('en-GB')} of each thing.`;

/** find.give: the GM sends things and coin, in one request. Answers the send's first log line (for its Undo). */
export const giveFind = defineCommand({
  name: 'find.give',
  describe: giveFindSentence,
  target: (input: GiveFindInput) => ({ campaignId: input.campaignId }),
  allowed: (user, target: { campaignId: string }) => isMember(user, target.campaignId) && isGm(user, target.campaignId),
  run: async (db, _user, input, meta): Promise<CommandResult<GiveFindResult>> => {
    // Over the database's cap, said plainly and never asked for; any other refusal keeps the database's own words.
    if (input.things.some((thing) => thing.qty > MAX_SEND_PIECES)) return failed(TOO_MANY_WORDS);
    const { data, error } = await db.rpc('give_find', {
      campaign: input.campaignId,
      to_actor: input.to as string,
      place: input.placeId,
      things: input.things.map((thing) => (thing.name !== undefined ? { ...thing, name: storedName(thing.name) } : thing)) as unknown as Json,
      coins: input.coins as unknown as Json,
      rows: input.rows as unknown as Json,
    });
    if (error) return fromError(error);
    if (typeof data !== 'string') return failed("Couldn't send it. Try again.");
    const toName = input.named ?? [];
    if (toName.length === 0) return ok({ eventId: data, notNamed: false });
    let notNamed = !meta;
    if (meta) {
      // The send's own lines, in the order public.give_find made them (one per thing).
      const made = await db
        .from('events')
        .select('target_id, seq')
        .eq('campaign_id', input.campaignId)
        .eq('request_id', meta.requestId)
        .eq('target_table', 'inventory_lines')
        .is('before', null)
        .order('seq');
      const lines = made.error ? [] : (made.data as { target_id: string | null }[]);
      // The send stands either way, with its Undo (the reviews of #1101): a thing that couldn't be named arrives plain,
      // the toast says so, and the GM's eye on its piece names it.
      for (const one of toName) {
        const line = lines[one.thing]?.target_id;
        const named = line ? await db.rpc('name_item_truth', { piece: one.piece, lines: [line] }) : null;
        if (!named || named.error) notNamed = true;
      }
    }
    return ok({ eventId: data, notNamed });
  },
});

/** find.undo: the GM's Undo of a send, whole (things and coin back in one step), while nothing it made has changed. */
export const undoFind = defineCommand({
  name: 'find.undo',
  describe: undoFindSentence,
  target: (input: { campaignId: string; eventId: string }) => ({ campaignId: input.campaignId }),
  allowed: (user, target: { campaignId: string }) => isMember(user, target.campaignId) && isGm(user, target.campaignId),
  run: async (db, _user, input): Promise<CommandResult<null>> => {
    const { error } = await db.rpc('undo_find', { event_id: input.eventId });
    return error ? fromError(error) : ok(null);
  },
});

export const FIND_COMMANDS = [giveFind, undoFind, destroyTreasure, giveOutside] as const;

/**
 * The reason's find, when this line carries one. A counted send (M5, #1659) keeps its rows and their units in the GM
 * line's `after`: its reason names the rows only while they fit.
 */
export function findOf(event: LogEvent): { to: string | null; placeId: string | null; rows: string[]; units: RowUnits[] } | null {
  if (!event.reason?.startsWith('{')) return null;
  try {
    const find = (JSON.parse(event.reason) as { find?: Record<string, unknown> }).find;
    if (!find || typeof find !== 'object') return null;
    const rows = Array.isArray(event.after?.rows) ? event.after.rows : find.rows;
    return {
      to: typeof find.to === 'string' ? find.to : null,
      placeId: typeof find.placeId === 'string' ? find.placeId : null,
      rows: Array.isArray(rows) ? rows.filter((r): r is string => typeof r === 'string') : [],
      units: Array.isArray(event.after?.units) ? event.after.units.filter(isRowUnits) : [],
    };
  } catch {
    return null;
  }
}

const isRowUnits = (value: unknown): value is RowUnits =>
  isRecord(value) && typeof value.key === 'string' && typeof value.qty === 'number' && typeof value.of === 'number' && (value.coin === undefined || typeof value.coin === 'string');

/**
 * What went from this place (M5, #1659), from the GM's log of sends (those undone count for nothing) and the units
 * destroyed or given outside the party (#1732): `leftOf` says what is left of a row. A row a send named without a count went whole. A held thing counts at
 * every place she appears (dg-12), a hoard's row at this one. The database counts the same way (private.check_units_left).
 */
export function goneUnits(events: readonly LogEvent[], destroyed: readonly DestroyedUnits[], placeId: string): GoneUnits {
  const units = new Map<string, number>();
  const whole = new Set<string>();
  const here = (at: string, key: string) => at === placeId || heldOfKey(key) !== null;
  const add = (key: string, n: number) => units.set(key, (units.get(key) ?? 0) + n);
  for (const send of liveSends(events)) {
    const counted = new Set(send.units.map((u) => u.key));
    for (const u of send.units) if (here(send.placeId, u.key)) add(unitKey(u), u.qty);
    for (const key of send.rows) if (!counted.has(key) && here(send.placeId, key)) whole.add(key);
  }
  for (const d of destroyed) if (here(d.placeId, d.key)) add(unitKey(d), d.qty);
  return { units, whole };
}

/**
 * "Sent to <Name>" (PK5), read from the log, never stored on the piece: for this place, each hoard row (by `rowKey`)
 * a send named, to whom (`to` null: the party stash) and by which line. The latest send of a row wins; a send that was
 * undone (any of its lines reversed) and another place's send mark nothing.
 */
export function sentRows(events: readonly LogEvent[], placeId: string): Map<string, { to: string | null; eventId: string; seq: number }> {
  const out = new Map<string, { to: string | null; eventId: string; seq: number }>();
  for (const send of liveSends(events)) {
    if (send.placeId !== placeId) continue;
    // A held thing's key is the person's, not this place's hoard (sentHeld reads those).
    for (const row of send.rows) if (!heldOfKey(row)) out.set(row, { to: send.to, eventId: send.eventId, seq: send.seq });
  }
  return out;
}

/**
 * The held things the GM's sends gave away (dec5-gaps E, #189; dg-12's technical pick: read from the log, no record
 * per person), by held key (`heldKey`), at every place: to whom (`to` null: the party stash), at which place, and by
 * which send (its first line, for Take it back, find.undo). The latest send of a key wins; a send that was undone
 * marks nothing. Only the GM's log has the keys (on the send's GM-only line), so a player's log gives none.
 */
export function sentHeld(events: readonly LogEvent[]): Map<string, { to: string | null; placeId: string; eventId: string; seq: number }> {
  const out = new Map<string, { to: string | null; placeId: string; eventId: string; seq: number }>();
  for (const send of liveSends(events)) {
    for (const row of send.rows) if (heldOfKey(row)) out.set(row, { to: send.to, placeId: send.placeId, eventId: send.eventId, seq: send.seq });
  }
  return out;
}

/** The sends the GM reads the place of, oldest first, leaving out any that was undone (any of its lines reversed). */
export function liveSends(events: readonly LogEvent[]): { to: string | null; placeId: string; rows: string[]; units: RowUnits[]; eventId: string; seq: number }[] {
  const reverted = new Set(events.map((e) => e.revertsEventId).filter((id): id is string => !!id));
  const sends = new Map<string, LogEvent[]>();
  for (const e of events) {
    if (e.type !== 'find.give' || e.revertsEventId) continue;
    const key = e.requestId ?? e.id;
    sends.set(key, [...(sends.get(key) ?? []), e]);
  }
  const ordered = [...sends.values()].map((lines) => [...lines].sort((a, b) => a.seq - b.seq)).sort((a, b) => a[0]!.seq - b[0]!.seq);
  const out: { to: string | null; placeId: string; rows: string[]; units: RowUnits[]; eventId: string; seq: number }[] = [];
  for (const lines of ordered) {
    if (lines.some((e) => reverted.has(e.id))) continue;
    // The place and the rows are on the send's GM-only line (rp-4): the GM reads them; a player's lines name neither.
    const find = lines.map(findOf).find((f) => f !== null && f.placeId !== null);
    if (!find || find.placeId === null) continue;
    out.push({ to: find.to, placeId: find.placeId, rows: find.rows, units: find.units, eventId: lines[0]!.id, seq: lines[0]!.seq });
  }
  return out;
}

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value);

/** The campaign clock now and its changes, oldest first; `cut`: older changes may exist that were not read. */
export interface ClockChanges {
  seconds: number;
  changes: LogEvent[];
  cut: boolean;
}

/** Whether these changes hold one before this place in the log that gives the clock's time, the one `secondsAt` looks for. */
const reachesBack = (changes: readonly LogEvent[], seq: number): boolean => changes.some((e) => e.seq < seq && typeof e.after?.seconds === 'number');

/** The clock's seconds at a send; null when it can't be said, as when the changes read don't go back to it. */
export function secondsAtSend(seq: number, clock: ClockChanges): number | null {
  return clock.cut && !reachesBack(clock.changes, seq) ? null : secondsAt({ seq }, clock.changes, clock.seconds);
}

/**
 * The campaign clock now and its changes in the log (sf-8, TR1: when a find was sent, "Sent to Wren, turn 3."): the
 * send stores no game time, so the clock at a send is read from the clock's own changes around it (`secondsAtSend`). The
 * changes go back only as far as the oldest of `sends` needs, since the clock gains one at each move. `sends` is
 * awaited after the first page, so the two reads run side by side; null (the sends couldn't be read) reads every
 * change. Null when the clock or its changes can't be read.
 */
export async function loadClockChanges(
  db: Db,
  campaignId: string,
  sends: Promise<readonly { seq: number }[] | null>,
): Promise<ClockChanges | null> {
  const clock = await db.from('campaign_clocks').select('id, seconds').eq('campaign_id', campaignId).maybeSingle();
  if (clock.error || !clock.data) return null;
  const row = clock.data as { id: string; seconds: number };
  let cut = false;
  const changes = await loadTargetEvents(db, campaignId, 'campaign_clocks', row.id, async (page) => {
    const wanted = await sends;
    if (!wanted) return false;
    cut = reachesBack(page, Math.min(...wanted.map((s) => s.seq)));
    return cut;
  });
  return changes && { seconds: Number(row.seconds), changes, cut };
}

/**
 * The places sends were made at, by their row id (dec5-gaps F, #192: "Sent before: …, at 4. The Customs Shed."): each
 * place's name and the pack entry it was made from, for its map key. Places the reader can't read are left out; null
 * when the read failed (the caller keeps what it read before).
 */
export async function loadSentPlaces(db: Db, ids: readonly string[]): Promise<Map<string, { name: string; packId: string | null; entryId: string | null }> | null> {
  if (ids.length === 0) return new Map();
  const { data, error } = await db.from('places').select('id, name, pack_id, pack_entry_id').in('id', [...ids]);
  if (error || !data) return null;
  // The columns selected above, as the places table types them (the stand-in database's rows are untyped).
  return new Map((data as { id: string; name: string; pack_id: string | null; pack_entry_id: string | null }[]).map((p) => [p.id, { name: p.name, packId: p.pack_id, entryId: p.pack_entry_id }]));
}

/**
 * The coin a find put in a purse (K21, PK3), from the find's log lines this reader may read: the `find.give` line on
 * `purses`, each coin's amount after less before, where it grew. Only the purse's readers (the receiver's player and the
 * GM, or every member for the party stash; pu-9) get that line, so anyone else gets null: no amount ever reaches them
 * from here. A line undone, or one that undoes, counts for nothing. Null when the reader holds no such line.
 */
export function findCoinOf(events: readonly LogEvent[]): Coins | null {
  const undone = new Set(events.flatMap((e) => (e.revertsEventId ? [e.revertsEventId] : [])));
  const lines = events.filter((e) => e.type === 'find.give' && e.targetTable === 'purses' && !e.revertsEventId && !undone.has(e.id));
  if (lines.length === 0) return null;
  const coins: Coins = {};
  for (const line of lines) {
    const before = isRecord(line.before) && isRecord(line.before.coins) ? line.before.coins : {};
    const after = isRecord(line.after) && isRecord(line.after.coins) ? line.after.coins : {};
    for (const [key, now] of Object.entries(after)) {
      const was = typeof before[key] === 'number' ? (before[key] as number) : 0;
      if (typeof now === 'number' && Number.isInteger(now) && Number.isInteger(was) && now > was) coins[key] = (coins[key] ?? 0) + (now - was);
    }
  }
  return coins;
}
