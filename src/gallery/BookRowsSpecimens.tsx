// A place's book text on the Scene's card (spec scene-build SB3; #1671; page 97, 97-G1, approved 2026-12-21, and the
// phone's 97-H2) in the component gallery: the frame's words with one eye on, the longest invented text, and the eyes
// still being read. In the book's faces and on the place card, as the Scene draws it. Invented words only.
import type { ReactElement, ReactNode } from 'react';
import { bookCardOf } from '../modules/expedition/bookCard.ts';
import { bookRowsOf } from '../modules/expedition/bookRows.ts';
import { tableEntriesOf } from '../modules/expedition/placeRules.ts';
import { BOOK_PLACES } from '../testing/bookPlaces.ts';
import { BookFaces } from '../ui/BookFaces.tsx';
import { BookRows, type BookRowEyes } from '../ui/BookRows.tsx';

type SpecimenPart = (props: { name: string; children: ReactNode }) => ReactElement;

const PACK = 'pack-reed';
const nothing = () => {};
/** The straw is shown; every other row is not. */
const EYES: BookRowEyes = { shown: (rowId) => rowId === 'straw', onToggle: nothing, glowClass: (className) => className };

function Place({ of, eyes }: { of: keyof typeof BOOK_PLACES; eyes: BookRowEyes | null }) {
  const { place, entries } = BOOK_PLACES[of];
  const all = entries.map((entry) => ({ ...entry, packId: PACK, packEntryId: entry.id }));
  return (
    <section className="place-page__card">
      <BookRows card={bookCardOf(bookRowsOf(place, all))} tableEntry={tableEntriesOf(all, PACK)} eyes={eyes} onTap={nothing} onCreature={nothing} />
    </section>
  );
}

export function BookRowsSpecimens({ Specimen }: { Specimen: SpecimenPart }) {
  return (
    <BookFaces>
      <Specimen name="Read aloud, rows and their lists, a danger, the boxes, a table: the straw shown to the players">
        <Place of="1" eyes={EYES} />
      </Specimen>
      <Specimen name="The longest text, names and numbers">
        <Place of="long" eyes={EYES} />
      </Specimen>
      <Specimen name="The eyes still being read: their column stays empty">
        <Place of="1" eyes={null} />
      </Specimen>
    </BookFaces>
  );
}
