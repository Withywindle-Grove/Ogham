// What a thing named in a place's book text opens (#1674, #2356), from its own box, row or link: treasure still here its
// sheet; a thing that one person at the place still holds that person's thing, to give; any other its words.
import { useState, type ReactNode } from 'react';
import { bookRowsOf } from '../modules/expedition/bookRows.ts';
import { personHolds, personOf, type PersonHolds } from '../modules/expedition/personHolds.ts';
import type { Piece } from '../modules/expedition/placePlay.ts';
import { BookDetailPopUp, type BookDetail } from './BookDetail.tsx';
import type { HeldThingAt } from './HeldItemSheet.tsx';
import { personIdOf } from './PersonSheet.tsx';
import { bookReader, type AtHandRead } from './placeLinesAtHand.ts';

/** The place the party is at, as its people are found there: its pack, its entry's words and its pieces. */
export interface PeopleAt {
  pack: string | null;
  data: Record<string, unknown>;
  pieces: readonly Piece[];
}

/** Everyone the place names, by their entry's id: its pieces, and the people its words open (#2383). */
export const peopleNamed = (data: Record<string, unknown> | null, pieces: readonly Piece[]): string[] => [
  ...pieces.flatMap((piece) => personIdOf(piece) ?? []),
  ...(data ? bookRowsOf(data, []).flatMap(({ tap }) => (tap?.kind === 'npc' ? [tap.id] : [])) : []),
];

/** A person whose entry gives them a thing. */
export interface Holder {
  personId: string;
  /** The id their line names it by. */
  itemId: string;
  /** It has a sheet of its own there: a magic item the pack marks in rows. */
  rows: boolean;
  /** All they hold. */
  holds: PersonHolds;
}

/**
 * The people at the place whose entries give them this thing. Whether it is still theirs is the log's to say. Where two
 * have it nobody is chosen: which of them the words mean is not known.
 */
export function holdersOf(read: AtHandRead, { pack, data, pieces }: PeopleAt, id: string, home: string | null): Holder[] {
  const { byRef } = bookReader(read, home);
  // The entry the ids name now: a line may keep an item's old id.
  const now = (named: string) => byRef(`item/${named}`)?.packEntryId;
  const wanted = now(id);
  if (wanted === undefined) return [];
  const order = read.packs.map((p) => p.packId);
  const people = new Set(peopleNamed(data, pieces).flatMap((personId) => personOf(read.entries, personId, order, pack) ?? []));
  return [...people].flatMap((person) => {
    const holds = personHolds(person, read.entries, order);
    const things = holds?.things.filter((thing) => now(thing.itemId) === wanted) ?? [];
    const marked = things.find((thing) => thing.magic?.sheet.rows);
    const line = marked ?? things[0];
    return holds && line?.itemId ? [{ personId: person.packEntryId, itemId: line.itemId, rows: marked !== undefined, holds }] : [];
  });
}

/**
 * The pop-up of a book entry's words, and the taps that open it. `say` says why nothing opens.
 * `readItem` finds a thing's words and hands them on: `held` opens it as its `holder`'s, `free` (no holder) as nobody's.
 */
export function useBookDetail(
  read: AtHandRead | null,
  say: { reading: (at: Element) => void; notInPacks: (at: Element) => void },
): { open: (detail: BookDetail) => void; readItem: (id: string, at: Element, home: string | null, holder: Holder | null, held: (personId: string, thing: HeldThingAt) => void, free: (detail: BookDetail) => void) => void; sheet: ReactNode } {
  const [detail, setDetail] = useState<BookDetail | null>(null);
  return {
    open: setDetail,
    readItem: (id, at, home, holder, held, free) => {
      if (!read) return say.reading(at);
      const found = bookReader(read, home).lineOf(`item/${id}`)?.detail;
      if (!found) return say.notInPacks(at);
      if (holder) held(holder.personId, { itemId: holder.itemId, rows: holder.rows, detail: found });
      else free(found);
    },
    sheet: detail && <BookDetailPopUp detail={detail} onClose={() => setDetail(null)} />,
  };
}
