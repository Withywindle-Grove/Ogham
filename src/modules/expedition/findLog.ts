// The expedition module's find lines (LW7, #1522; spec log-words-rest, "LW6 to LW11"): a find sent (find.give) and
// its Undo (find.undo), moved word for word from core's describeEntry with the reader of the find's reason. The stash
// toast (src/app/stashWords.ts) reads these lines through the registry.
import type { LogEntry, LogEvent, LogSentence } from '../../core/events.ts';
import { possessive } from '../../core/nameWords.ts';

/**
 * Where a find was found and whom it went to (K28), from the reason K16b's find command writes on each of its events:
 * `{"find":{"to":"<character id>" | null,"placeId":"…","hoardId"?:"…","coin"?:true}}` (`to` null: the party stash).
 * Ids only, never names nor an amount: the reason reaches every reader of the line, and each reader's own names say
 * the place and hoard only where they were shown them. Empty when no event carries it.
 */
type FindReason = { to: string | null; placeId: string | null; hoardId: string | null; coin: boolean; heldFrom: string[] };

function findOf(entry: LogEntry): FindReason {
  // K16b (rp-4, the lead on #828): the party's lines carry no place; the GM's own line of the send does. The reader
  // takes the line that names the place when it can read one (the GM), else the first find it reads.
  const found = entry.events.map((e) => findIn(e)).filter((f) => f !== null);
  return found.find((f) => f.placeId !== null) ?? found[0] ?? { to: null, placeId: null, hoardId: null, coin: false, heldFrom: [] };
}

// A held thing's key (dec5-gaps E, #189), as findSend.ts writes it: "held:<the person's pack id>:<the item's id>".
// Only the send's GM-only line carries one.
const HELD_KEY = /^held:([a-z0-9][a-z0-9_.-]{0,79}):[a-z0-9][a-z0-9_.-]{0,79}$/;

function findIn(e: LogEvent): FindReason | null {
  if (!e.reason?.startsWith('{')) return null;
  try {
    const parsed = JSON.parse(e.reason) as { find?: Record<string, unknown> };
    const find = parsed.find;
    if (!find || typeof find !== 'object') return null;
    const text = (v: unknown) => (typeof v === 'string' && v.trim() ? v.trim() : null);
    const rows = Array.isArray(find.rows) ? find.rows.filter((r): r is string => typeof r === 'string') : [];
    // Whose held things went: every row a held key, the people it names (a send of a hoard's rows names none).
    const held = rows.map((r) => HELD_KEY.exec(r)?.[1] ?? null);
    const people = held.filter((p): p is string => p !== null);
    const heldFrom = rows.length > 0 && people.length === rows.length ? [...new Set(people)] : [];
    return { to: typeof find.to === 'string' ? find.to : null, placeId: text(find.placeId), hoardId: text(find.hoardId), coin: find.coin === true, heldFrom };
  } catch {
    return null; // Not a find's reason.
  }
}

// A find (K28; its command is K16b's; "You" on the GM's own log, dgc-8): "Your GM gave <Name> <thing>, from <hoard> at
// <place>." or "Your GM put <thing> in the party stash, …"; "…, at <place>." where the piece names no hoard. Coin names
// its amount only for a reader who reads the purse's change (its line is the receiver's player's and the GM's);
// everyone else reads "coin".
export const giveFindSentence: LogSentence = (entry, { gm, names, named, item, pieces, coinAmount, coinMoved }) => {
  const find = findOf(entry);
  const made = entry.events.filter((e) => e.targetTable === 'inventory_lines' && e.before === null && e.after);
  const things = made.map((e) => pieces(item(e.after!, e.targetId), e.after!.item_data, e.after!.qty));
  // A held thing sent (dec5-gaps E, #189; dg-16), on the GM's log only (its key is on the GM-only line): "You gave
  // Wren the iron key (Mother Sedge's)." One thing, from one person whose name the GM's library has; anything else
  // reads as every send does.
  const person = find.heldFrom.length === 1 ? names.heldPeople?.get(find.heldFrom[0]!) : undefined;
  if (person && made.length === 1 && !find.coin) {
    const qty = made[0]!.after!.qty;
    const what = typeof qty === 'number' && qty > 1 ? things[0]! : `the ${things[0]!}`;
    return find.to === null
      ? `${gm} put ${what} (${possessive(person)}) in the party stash.`
      : `${gm} gave ${named(names.characters, find.to, 'a character')} ${what} (${possessive(person)}).`;
  }
  const money = coinMoved() ? coinAmount() : find.coin ? 'coin' : null;
  const list = [...things, ...(money ? [money] : [])].join(', ') || 'something';
  // Where (the lead, 2026-11-14): named only for a reader whose group has been shown the place (names.placeNames
  // holds only those, by their shown names); the hoard, only as the reader may read it (names.hoards).
  const place = find.placeId ? names.placeNames?.get(find.placeId) : undefined;
  const hoard = place && find.hoardId ? names.hoards?.get(find.hoardId) : undefined;
  const where = !place ? '' : hoard ? `, from ${hoard} at ${place}` : `, at ${place}`;
  return find.to === null ? `${gm} put ${list} in the party stash${where}.` : `${gm} gave ${named(names.characters, find.to, 'a character')} ${list}${where}.`;
};

// Units of a thing destroyed at a place (M5 of the Scene build, #1659), the GM's log alone: "You destroyed Burnt letter, at
// Old mill." and, for more than one, "Arrows ×3".
export const destroyTreasureSentence: LogSentence = (entry, { gm, names, counted }) => {
  const row = entry.main.after ?? entry.main.before ?? {};
  const place = typeof row.place_id === 'string' ? names.placeNames?.get(row.place_id) : undefined;
  return `${gm} destroyed ${counted(typeof row.name === 'string' ? row.name : 'something', row.qty)}${place ? `, at ${place}` : ''}.`;
};

// Treasure given from a place to someone outside the party (#1732), the GM's log alone: "You gave Reed arrows ×5 to Old
// Marrow, at The Drowned Mill." A line for each row it took, in one entry: the things' counts together, each coin by its
// words.
export const giveOutsideSentence: LogSentence = (entry, { gm, names, counted }) => {
  const rows = entry.events.filter((e) => e.targetTable === 'place_units_gone').map((e) => e.after ?? {});
  const things = rows.filter((r) => typeof r.coin !== 'string');
  const coin = rows.flatMap((r) => (typeof r.coin === 'string' ? [names.coinAmount?.(r.coin, Number(r.qty)) ?? `${Number(r.qty)} ${r.coin}`] : []));
  const first = rows[0] ?? {};
  const name = typeof first.name === 'string' ? first.name : 'something';
  const list = [...(things.length > 0 || rows.length === 0 ? [counted(name, things.reduce((sum, r) => sum + Number(r.qty), 0))] : []), ...coin].join(', ');
  const place = typeof first.place_id === 'string' ? names.placeNames?.get(first.place_id) : undefined;
  return `${gm} gave ${list} to ${typeof first.given_to === 'string' ? first.given_to : 'someone outside the party'}${place ? `, at ${place}` : ''}.`;
};

// A find undone (K16b, pk-12; the GM's own Undo, public.undo_find): "Your GM took back <thing>, <coin>." Coin names its
// amount only for a reader of the purse's change, as above. On the GM's own log "You took back …" (sitting C of loop 4,
// ⚑ 10).
export const undoFindSentence: LogSentence = (entry, { gm, item, pieces, coinAmount, coinMoved }) => {
  const things = entry.events
    .filter((e) => e.targetTable === 'inventory_lines' && e.before && e.after === null)
    .map((e) => pieces(item(e.before!, e.targetId), e.before!.item_data, e.before!.qty));
  const money = coinMoved() ? coinAmount() : null;
  const list = [...things, ...(money ? [money] : [])].join(', ') || 'a find';
  return `${gm} took back ${list}.`;
};
