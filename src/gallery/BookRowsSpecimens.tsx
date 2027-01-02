// A place's book text on the Scene's card (spec scene-build SB3; #1671; page 97, 97-G1, approved 2026-12-21, and the
// phone's 97-H2) in the component gallery: the frame's words with one eye on, the longest invented text, and the eyes
// still being read; then the long store of page 102 (102-G1), its headings folded and one of its rows shown, and the same
// with pictures in its text (#2043); the rows that give treasure (#2383), the things a sentence names (#2385), and the requests the words link (#2417). In the book's faces and on the place card, as the Scene draws it. Invented words only.
import type { ReactElement, ReactNode } from 'react';
import type { BookEntry } from '../app/PlaceBook.tsx';
import { bookCardOf } from '../modules/expedition/bookCard.ts';
import { bookPicturesOf, bookRowsOf } from '../modules/expedition/bookRows.ts';
import { tableEntriesOf } from '../modules/expedition/placeRules.ts';
import { BOOK_PLACES } from '../testing/bookPlaces.ts';
import { PLACE_PICTURE_SVGS, svgAddress } from '../testing/shownPictures.ts';
import { BookFaces } from '../ui/BookFaces.tsx';
import type { BookRowPictures } from '../ui/BookRowPictures.tsx';
import type { BookLinks } from '../ui/bookLinks.ts';
import { BookRows, type BookRowEyes, type BookRowsProps } from '../ui/BookRows.tsx';

type SpecimenPart = (props: { name: string; children: ReactNode }) => ReactElement;

const PACK = 'pack-reed';
const nothing = () => {};
/** The straw is shown, and the bins of the long store; every other row is not. */
const isShown = (rowId: string) => rowId === 'straw' || rowId === 'bins';
const EYES: BookRowEyes = { shown: isShown, shownOf: (rowId) => Number(isShown(rowId)), onToggle: nothing, glowClass: (className) => className };
/** One address for each drawing, made when it is first drawn. */
const addresses = new Map<string, string>();
function addressOf(id: string): string | undefined {
  const svg = PLACE_PICTURE_SVGS[id];
  if (svg && !addresses.has(id)) addresses.set(id, svgAddress(svg));
  return addresses.get(id);
}
/** The lamps are shown; the picture the pack holds no file of leaves nothing. */
const PICTURES: BookRowPictures = {
  of: (id) => {
    const src = addressOf(id);
    return src ? { src } : 'missing';
  },
  onBroken: nothing,
  eyes: { shown: (id) => id === 'store-art-lamps', onToggle: nothing, glowClass: (className) => className },
};

/** Every row still gives, but the jar and the net locker, which are given; or what went is still being read. */
const GIVING: NonNullable<BookRowsProps<BookEntry>['giving']> = (tap) => (tap.kind === 'hoard' && (tap.name === 'Clay jar' || tap.name === 'Net locker') ? 'given' : 'toGive');
const UNREAD: typeof GIVING = () => 'unread';

/** The gin still gives and the long one was given; nobody there has the bell. */
const NAMED: NonNullable<BookLinks['giving']> = ({ id }) => (id === 'tin-bell' ? null : id === 'long-lantern' ? 'given' : 'toGive');

/** The first request was told; the others were not. */
const TOLD: NonNullable<BookLinks['telling']> = ({ kind, id }) => (kind !== 'adventureHook' ? null : id === 'odo-request' ? 'given' : 'toGive');
const TOLD_UNREAD: typeof TOLD = ({ kind }) => (kind === 'adventureHook' ? 'unread' : null);

function Place({ of, eyes, giving, named, told }: { of: keyof typeof BOOK_PLACES; eyes: BookRowEyes | null; giving?: typeof GIVING; named?: typeof NAMED; told?: typeof TOLD }) {
  const { place, entries } = BOOK_PLACES[of];
  const all = entries.map((entry) => ({ ...entry, packId: PACK, packEntryId: entry.id }));
  return (
    <section className="place-page__card">
      <BookRows card={bookCardOf(bookRowsOf(place, all), bookPicturesOf(place))} tableEntry={tableEntriesOf(all, PACK)} eyes={eyes} pictures={PICTURES} onTap={nothing} onCreature={nothing} {...(giving && { giving })} links={{ canOpen: ({ kind, id }) => all.some((e) => e.kind === kind && e.id === id), onOpen: nothing, ...(named && { giving: named }), ...(told && { telling: told }) }} />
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
      <Specimen name="Headings that fold, all shut; players see one row of a shut one">
        <Place of="folds" eyes={EYES} />
      </Specimen>
      <Specimen name="Pictures in the text: a small copy on a shut heading; open, a picture with its eye and a diagram with none">
        <Place of="pictures" eyes={EYES} />
      </Specimen>
      <Specimen name="A tall picture before any heading, and the longest text round it">
        <Place of="picturesLong" eyes={EYES} />
      </Specimen>
      <Specimen name="The book's bold, italic and underlined words, with a link and links inside them, in each kind of row">
        <Place of="marks" eyes={EYES} />
      </Specimen>
      <Specimen name="Rows and a box that give treasure, with the open hand; a row and a box all given">
        <Place of="treasure" eyes={EYES} giving={GIVING} />
      </Specimen>
      <Specimen name="The same rows while what went is still being read: the hand's room is kept">
        <Place of="treasure" eyes={EYES} giving={UNREAD} />
      </Specimen>
      <Specimen name="Things that a sentence names: one to give, a long one given, one that is only a link, and one in a row with its own hand">
        <Place of="named" eyes={EYES} giving={GIVING} named={NAMED} />
      </Specimen>
      <Specimen name="People's requests: the first told, the others with their note, one beside a thing to give">
        <Place of="requests" eyes={EYES} named={NAMED} told={TOLD} />
      </Specimen>
      <Specimen name="The same requests while what was told is still being read: the note's room is kept">
        <Place of="requests" eyes={EYES} named={NAMED} told={TOLD_UNREAD} />
      </Specimen>
    </BookFaces>
  );
}
