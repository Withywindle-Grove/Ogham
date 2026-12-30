// What a thing named in a place's book text opens (#1674, #2356), from its own box, row or link: treasure still here its
// sheet; a thing that one person at the place still holds that person's thing, to give; any other its words.
import { useState, type ReactNode } from 'react';
import { bookRowsOf } from '../modules/expedition/bookRows.ts';
import { personHolds, personOf, type PersonHolds } from '../modules/expedition/personHolds.ts';
import type { Piece } from '../modules/expedition/placePlay.ts';
import { BookDetailPopUp, type BookDetail } from './BookDetail.tsx';
import { personIdOf, type HeldThingAt } from './PersonSheet.tsx';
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

/**
 * The one person at the place whose entry gives them this thing, the id their line names it by, and whether it has a sheet
 * of its own there (`rows`: a magic item the pack marks in rows), with all they hold; null where nobody has it and where two people do. Whether
 * it is still theirs is the log's to say, which the person's sheet reads.
 */
export function holderOf(read: AtHandRead, { pack, data, pieces }: PeopleAt, id: string, home: string | null): { personId: string; itemId: string; rows: boolean; holds: PersonHolds } | null {
  const { byRef } = bookReader(read, home);
  // The entry the ids name now: a line may keep an item's old id.
  const now = (named: string) => byRef(`item/${named}`)?.packEntryId;
  const wanted = now(id);
  if (wanted === undefined) return null;
  const order = read.packs.map((p) => p.packId);
  const people = new Set(peopleNamed(data, pieces).flatMap((personId) => personOf(read.entries, personId, order, pack) ?? []));
  const holders = [...people].flatMap((person) => {
    const holds = personHolds(person, read.entries, order);
    const things = holds?.things.filter((thing) => now(thing.itemId) === wanted) ?? [];
    const marked = things.find((thing) => thing.magic?.sheet.rows);
    const line = marked ?? things[0];
    return holds && line?.itemId ? [{ personId: person.packEntryId, itemId: line.itemId, rows: marked !== undefined, holds }] : [];
  });
  return holders.length === 1 ? holders[0]! : null;
}

/**
 * The pop-up of a book entry's words, and the taps that open it. `say` says why nothing opens.
 * `readItem` asks `held` to open a thing that one of `people` holds; null people: nobody can be given it here.
 */
export function useBookDetail(
  read: AtHandRead | null,
  say: { reading: (at: Element) => void; notInPacks: (at: Element) => void },
): { open: (detail: BookDetail) => void; readItem: (id: string, at: Element, home: string | null, people: PeopleAt | null, held: (personId: string, thing: HeldThingAt) => void) => void; sheet: ReactNode } {
  const [detail, setDetail] = useState<BookDetail | null>(null);
  return {
    open: setDetail,
    readItem: (id, at, home, people, held) => {
      if (!read) return say.reading(at);
      const found = bookReader(read, home).lineOf(`item/${id}`)?.detail;
      if (!found) return say.notInPacks(at);
      const holder = people && holderOf(read, people, id, home);
      if (holder) held(holder.personId, { itemId: holder.itemId, rows: holder.rows, detail: found });
      else setDetail(found);
    },
    sheet: detail && <BookDetailPopUp detail={detail} onClose={() => setDetail(null)} />,
  };
}
