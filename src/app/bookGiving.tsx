// Which taps in the GM's place text can give something (#2383; Francis approved the sign, 28 Dec 2026), so that the card
// can draw it: treasure still at the place, or a thing that one person there still holds. The same look-ups as the tap's
// own (`useBookTaps`), so a row with the sign gives. Nothing is read for it: it uses what the treasure's sheet and the
// people's sheets read as the page opens.
import { useMemo } from 'react';
import type { LogEvent } from '../core/events.ts';
import type { BookTap } from '../modules/expedition/bookRows.ts';
import { goneUnits, sentHeld } from '../modules/expedition/findSend.ts';
import { leftOf, type DestroyedUnits } from '../modules/expedition/hoardUnits.ts';
import { heldGivable } from '../modules/expedition/personGive.ts';
import { heldStates } from '../modules/expedition/personHolds.ts';
import type { Piece } from '../modules/expedition/placePlay.ts';
import type { Giving } from '../modules/expedition/treasureHere.ts';
import { holderOf, type PeopleAt } from './bookItemTap.tsx';
import type { BookEntry } from './PlaceBook.tsx';
import type { AtHandRead } from './placeLinesAtHand.ts';

/** What went from every place: the GM's sends, and what was destroyed or given outside the party. */
export interface GoneLog {
  events: readonly LogEvent[];
  destroyed: readonly DestroyedUnits[];
}

/** What a tap can give; null for one that never gives. */
export type BookGiving = (tap: BookTap<BookEntry>) => Giving | null;

/** The one that says most first: what the tap opens gives before it only tells. */
const ORDER: readonly Giving[] = ['toGive', 'unread', 'given', 'none'];

/** What a person at the place can still give of a thing, by its id; each is looked up once and kept. */
function heldGivingOf(read: AtHandRead | null, people: PeopleAt | null, home: string | null, placeId: string | null, log: GoneLog | null): (itemId: string) => Giving | null {
  if (!read || !people) return () => null;
  const sent = log && sentHeld(log.events);
  const left = log && leftOf(goneUnits(log.events, log.destroyed, placeId ?? ''));
  const givingOf = (itemId: string): Giving | null => {
    const holder = holderOf(read, people, itemId, home);
    if (!holder) return null;
    if (!sent || !left) return 'unread';
    const things = heldStates(holder.holds, sent, [], left).filter((thing) => thing.itemId === holder.itemId);
    return things.some(heldGivable) ? 'toGive' : things.length > 0 ? 'given' : 'none';
  };
  const kept = new Map<string, Giving | null>();
  return (itemId) => {
    const known = kept.get(itemId);
    if (known !== undefined) return known;
    const giving = givingOf(itemId);
    kept.set(itemId, giving);
    return giving;
  };
}

export function useBookGiving({
  read,
  packs,
  cardData,
  pieces,
  placeId,
  standing,
  hoards,
  log,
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
}): BookGiving {
  const { card, party } = packs;
  // Read ahead and between expeditions nobody is given what a person holds.
  const held = standing.underWay && !standing.ahead;
  const heldGiving = useMemo(() => heldGivingOf(held ? read : null, cardData && { pack: party, data: cardData, pieces }, card, placeId, log), [held, read, cardData, party, pieces, card, placeId, log]);

  return (tap) => {
    if (standing.ahead || (tap.kind !== 'hoard' && tap.kind !== 'item')) return null;
    const id = tap.kind === 'item' ? (tap.entry?.packEntryId ?? tap.id) : null;
    const says = tap.kind === 'hoard' ? [hoards.hoardGiving(tap.name)] : [hoards.itemGiving(id!), heldGiving(id!)];
    const now = ORDER.find((giving) => says.includes(giving)) ?? null;
    // The party is on its way there (#2302): nothing can be given yet.
    return now && standing.coming ? 'unread' : now;
  };
}
