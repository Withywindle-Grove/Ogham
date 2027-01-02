// Which taps in the GM's place text can give something (#2383; Francis approved the sign, 28 Dec 2026), so that the card
// can draw it: treasure still at the place, or a thing that one person there still holds; so for a thing that a sentence
// names (#2385), and "Given" for one that nobody held once it was given here. The same look-ups as the tap's
// own (`useBookTaps`), so a row with the sign gives. Nothing is read for it: it uses what the treasure's sheet and the
// people's sheets read as the page opens.
import { useMemo } from 'react';
import type { LogEvent } from '../core/events.ts';
import type { BookTap } from '../modules/expedition/bookRows.ts';
import { goneUnits, sentHeld, thingKey, thingsSent } from '../modules/expedition/findSend.ts';
import { leftOf, type DestroyedUnits } from '../modules/expedition/hoardUnits.ts';
import { heldGivable } from '../modules/expedition/personGive.ts';
import { heldStates } from '../modules/expedition/personHolds.ts';
import type { Piece } from '../modules/expedition/placePlay.ts';
import type { Giving } from '../modules/expedition/treasureHere.ts';
import { holdersOf, type Holder, type PeopleAt } from './bookItemTap.tsx';
import type { BookEntry } from './PlaceBook.tsx';
import { bookReader, type AtHandRead } from './placeLinesAtHand.ts';

/** What went from every place: the GM's sends, and what was destroyed or given outside the party. */
export interface GoneLog {
  events: readonly LogEvent[];
  destroyed: readonly DestroyedUnits[];
}

/** What a person here can still give of a thing, by its id and the pack it is looked for in first. */
export interface HeldHere {
  /** What its one holder's gives; null where nobody has it, and where two people do. */
  giving: Giving | null;
  /** The one holder; null as above. */
  holder: Holder | null;
  /** Read, and nobody here has any of it left: a give of it takes it from no one (#2385). */
  free: boolean;
  /** The holders' keys for it in the log. */
  keys: ReadonlySet<string>;
}

export interface BookGiving {
  /** What a tap on a row or a box can give; null for one that never gives. */
  tap: (tap: BookTap<BookEntry>) => Giving | null;
  /** The same for an item that a sentence names (#2385), `home` the pack its link leads to. */
  item: (id: string, home: string | null) => Giving | null;
  /** Whether a give of this item takes it from nobody: none of it is in the place's treasure or with a person here. */
  nobodyHas: (id: string, home: string | null) => boolean;
  held: (id: string, home: string | null) => HeldHere;
}

/** The one that says most first: what the tap opens gives before it only tells. */
const ORDER: readonly Giving[] = ['toGive', 'unread', 'given', 'none'];
const NOBODY: HeldHere = { giving: null, holder: null, free: true, keys: new Set() };

/** Each answer is looked up once and kept. */
function keptBy<T>(of: (id: string, home: string | null) => T): (id: string, home: string | null) => T {
  const kept = new Map<string, T>();
  return (id, home) => {
    const key = `${home ?? ''}|${id}`;
    if (!kept.has(key)) kept.set(key, of(id, home));
    return kept.get(key)!;
  };
}

function heldHereOf(read: AtHandRead | null, people: PeopleAt | null, placeId: string | null, log: GoneLog | null): BookGiving['held'] {
  if (!read || !people) return () => NOBODY;
  const sent = log && sentHeld(log.events);
  const left = log && leftOf(goneUnits(log.events, log.destroyed, placeId ?? ''));
  return keptBy((id, home) => {
    const holders = holdersOf(read, people, id, home);
    if (holders.length === 0) return NOBODY;
    const holder = holders.length === 1 ? holders[0]! : null;
    const keys = new Set(holders.flatMap(({ holds, itemId }) => holds.things.flatMap((thing) => (thing.itemId === itemId ? [thing.key] : []))));
    if (!sent || !left) return { giving: holder && 'unread', holder, free: false, keys };
    const things = holders.flatMap(({ holds }) => heldStates(holds, sent, [], left).filter((thing) => keys.has(thing.key)));
    const free = !things.some(heldGivable);
    return { giving: holder && (!free ? 'toGive' : things.length > 0 ? 'given' : 'none'), holder, free, keys };
  });
}

/** The items given at this place that nobody here had, by `thingKey`. */
const givenFreely = (log: GoneLog | null, placeId: string | null): ReadonlySet<string> =>
  new Set(log ? thingsSent(log.events).flatMap((send) => (send.rows.length === 0 && send.placeId === placeId ? [...send.things] : [])) : []);

export function useBookGiving({
  read,
  packs,
  cardData,
  pieces,
  placeId,
  standing,
  hoards,
  log,
  freeLog,
}: {
  read: AtHandRead | null;
  packs: { card: string | null; party: string | null };
  /** The card's own entry. */
  cardData: Record<string, unknown> | null;
  pieces: readonly Piece[];
  /** The party's place; null until its visit is read. */
  placeId: string | null;
  standing: { ahead: boolean; underWay: boolean; coming?: boolean };
  hoards: { hoardGiving: (name: string) => Giving | null; itemGiving: (itemId: string) => Giving | null };
  /** Null until it is read, and where the page reads none. */
  log: GoneLog | null;
  /** The same, also where only a tap on a thing that nobody holds had it read (`useFreeGive`). */
  freeLog: GoneLog | null;
}): BookGiving {
  const { card, party } = packs;
  // Read ahead and between expeditions nobody is given what a person holds.
  const held = standing.underWay && !standing.ahead;
  const people = held && cardData;
  const heldHere = useMemo(() => heldHereOf(read, people ? { pack: party, data: people, pieces } : null, placeId, log), [read, people, party, pieces, placeId, log]);
  const freely = useMemo(() => givenFreely(freeLog, placeId), [freeLog, placeId]);
  const keyOf = useMemo(
    () =>
      keptBy((id, home) => {
        const entry = read && freely.size > 0 ? bookReader(read, home).byRef(`item/${id}`) : null;
        return entry && thingKey(entry.packId, entry.packEntryId);
      }),
    [read, freely],
  );

  /** What most of these say; the party on its way there (#2302), nothing can be given yet. */
  const most = (says: readonly (Giving | null)[]): Giving | null => {
    const now = ORDER.find((giving) => says.includes(giving)) ?? null;
    return now && standing.coming ? 'unread' : now;
  };
  const item: BookGiving['item'] = (id, home) => {
    if (standing.ahead) return null;
    const key = keyOf(id, home);
    return most([hoards.itemGiving(id), heldHere(id, home).giving, key !== null && freely.has(key) ? 'given' : null]);
  };
  return {
    item,
    held: heldHere,
    nobodyHas: (id, home) => {
      const treasure = hoards.itemGiving(id);
      return treasure !== 'toGive' && treasure !== 'unread' && heldHere(id, home).free;
    },
    tap: (tap) => {
      if (standing.ahead) return null;
      if (tap.kind === 'hoard') return most([hoards.hoardGiving(tap.name)]);
      return tap.kind === 'item' ? item(tap.entry?.packEntryId ?? tap.id, card) : null;
    },
  };
}
