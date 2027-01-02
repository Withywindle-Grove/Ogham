// The players' place card (scene-build SB14, #1688; page 97, 97-P2, 97-P22, 97-Q10) in the component gallery, and on the
// layout page (`layout.html?placeCard=…`, src/testing/layoutHarness.tsx).
// Invented words only, standing in for a book's. The shown picture's small button is drawn on the real page
// (`?placePage=spot&picture=1`), which has a picture to show.
import type { ReactElement, ReactNode } from 'react';
import { PlayersPlaceCard, type PlayersPlaceCardProps } from '../app/PlayersPlaceCard.tsx';
import { PlayersScenePage } from '../app/PlayersScenePage.tsx';
import type { ShownBookPlace, ShownBookRow } from '../modules/expedition/bookRowShows.ts';
import type { VisitedPlace } from '../modules/expedition/exploration.ts';
import { readSharedKnowledge } from '../modules/expedition/placeKnowledge.ts';
import type { PlayersRule } from '../modules/expedition/placeRules.ts';
import { MARKED_WORDS } from '../testing/bookPlaces.ts';
import { BookFaces } from '../ui/BookFaces.tsx';

type SpecimenPart = (props: { name: string; children: ReactNode }) => ReactElement;

const AREA = 'The Drowned Harbour'; // words: names
const REGION = 'Saltwick Island'; // words: names
const LONG_NAME = 'The long drowned stair under the customs house where the ferrymen keep their oars'; // words: names

const above = (area: string): VisitedPlace['above'] => [
  { at: 1, name: REGION, kind: 'region' },
  { at: 2, name: area, kind: 'area' },
];
const visit = (at: number, placeId: string, name: string, area = AREA): VisitedPlace => ({ group: 1, at, placeId, name, kind: 'location', above: above(area) });
const VISITED = [visit(3, 'jetty', 'The Jetty'), visit(4, 'wreck', 'The Wreck'), visit(5, 'breakwater', 'The Breakwater')];

const row = (showId: string, block: ShownBookRow['block'], aloud = false): ShownBookRow => ({ showId, aloud, block });
const JETTY: ShownBookPlace = {
  group: 1,
  placeId: 'jetty',
  placeName: 'The Jetty',
  rows: [
    row('piles', { kind: 'p', text: 'Black piles and a slick deck, forty paces out over black water. Past the mooring ring, a skiff rocks under the ladder.' }, true),
    row('ring', { kind: 'lead', lead: 'Mooring ring', text: 'Fresh rope: someone tied up here this week.' }),
    row('ladder', { kind: 'lead', lead: 'Ladder', text: 'Iron rungs down to the water, the lowest three green.' }),
    row('planks', { kind: 'box', title: 'Slick planks', blocks: [{ kind: 'p', text: 'Anyone who runs on the deck may slide off it.' }] }),
    { ...row('hook', { kind: 'box', title: 'Eel-silver boathook', blocks: [{ kind: 'p', text: 'It hums while the tide turns.' }] }), spark: true, named: true },
    { ...row('odo', { kind: 'box', title: 'Odo Marsh', blocks: [{ kind: 'p', text: 'A tired smuggler.' }] }), named: true }, // words: names
    { ...row('crab', { kind: 'h', text: 'Tide crab' }), named: true },
  ],
};
const WRECK: ShownBookPlace = { group: 1, placeId: 'wreck', placeName: 'The Wreck', rows: [row('cog', { kind: 'p', text: 'A cog on her side on the bar; her ribs green with weed.' }, true)] };

const KNOWN = readSharedKnowledge([
  { group_number: 1, share_id: 's1', place_name: AREA, heading: 'What everyone knows', body: 'The harbour silted in a single winter.\nNobody crosses at slack water.', shared_clock: 0 },
  { group_number: 1, share_id: 's2', place_name: 'The Jetty', heading: 'The jetty', body: 'The piles were driven by the old ferry guild.', shared_clock: 0 },
]);
/** A section of a place the group doesn't know: the read sends it with no place's name (#1924). */
const NAMELESS = readSharedKnowledge([{ group_number: 1, share_id: 's3', place_name: '', heading: 'The drowned bell', body: 'It rings on the ebb, for those the sea has kept.', shared_clock: 0 }]);
const rule = (name: string, placeName = 'The Jetty'): PlayersRule => ({ group: 1, placeName, name, blocks: [{ kind: 'p', lead: '', text: 'A boat crosses in a turn; a swimmer takes three.' }], button: null });

const HERE = { placeId: 'jetty', name: 'The Jetty' };
/** Rows shown, two sections shared and two open rules (97-P2; rgs-2). */
const SHOWN: PlayersPlaceCardProps = { here: HERE, bookRows: [JETTY, WRECK], visited: VISITED, knowledge: KNOWN, rules: [rule('Falling into the harbour'), rule('Weather on the island', REGION)] };
/** On arrival: the trail and the name. */
const BARE: PlayersPlaceCardProps = { here: HERE, bookRows: [], visited: VISITED, knowledge: [], rules: [] };
const WITH_NAMELESS: PlayersPlaceCardProps = { ...SHOWN, rules: [], knowledge: [KNOWN[1]!, ...NAMELESS] };
/** The book's bold, italic and underlined words (#2366), as the players' read is to send them (#2367), and an open rule's. */
const MARKED: PlayersPlaceCardProps = {
  ...BARE,
  bookRows: [
    {
      ...JETTY,
      rows: [
        row('hall', { kind: 'p', text: MARKED_WORDS.aloud }, true),
        row('net', { kind: 'lead', lead: 'Net', text: MARKED_WORDS.net }),
        row('wants', { kind: 'list', items: [...MARKED_WORDS.list], numbered: false }),
        { ...row('dagger', { kind: 'box', title: 'Glass dagger', blocks: [{ kind: 'p', text: MARKED_WORDS.box }] }), named: true },
      ],
    },
  ],
  rules: [{ ...rule('Black water'), blocks: [{ kind: 'p', lead: '', text: '[[mark:b|Each turn]] in the water, a [[mark:u|save]] or [[mark:i|the cold]] takes hold.' }] }],
};
/** Long names, a long trail, a long word. */
const MESSY: PlayersPlaceCardProps = {
  here: { placeId: 'stair', name: LONG_NAME },
  bookRows: [
    {
      group: 1,
      placeId: 'stair',
      placeName: LONG_NAME,
      rows: [
        row('long', { kind: 'lead', lead: LONG_NAME, text: `${LONG_NAME}, and the water stair under it, by the tarred door` }),
        { ...row('person', { kind: 'box', title: LONG_NAME, blocks: [{ kind: 'p', text: 'Nobody has seen the whole of it.' }] }), named: true },
        row('sums', { kind: 'table', title: 'What the stair holds', columns: ['Thing', 'How many', 'Worth'], rows: [['Oars', '999', '0'], ['Saltwaterloggedmooringropes', '0', '999999']], rowIndex: 0 } as unknown as ShownBookRow['block']),
      ],
    },
  ],
  visited: [visit(6, 'stair', LONG_NAME, `${LONG_NAME}, below`)],
  knowledge: readSharedKnowledge([{ group_number: 1, share_id: 'm1', place_name: LONG_NAME, heading: LONG_NAME, body: 'The piles were driven by the old ferry guild.', shared_clock: 0 }]),
  rules: [rule('What the piles will bear when a boat is made fast to them in a rising sea', LONG_NAME)],
};

export function PlayersPlaceCardSpecimens({ Specimen }: { Specimen: SpecimenPart }) {
  return (
    <BookFaces>
      <Specimen name="The players' place card (97-P2; rgs-2): the trail, the name, the rows shown, then the shared sections and the open rules, words whole">
        <PlayersPlaceCard {...SHOWN} />
      </Specimen>
      <Specimen name="On arrival, nothing shown: the trail and the name, no empty box">
        <PlayersPlaceCard {...BARE} />
      </Specimen>
      <Specimen name="A section shared of a place the group does not know: no place's name (#1924)">
        <PlayersPlaceCard {...WITH_NAMELESS} />
      </Specimen>
      <Specimen name="Messy: long names, 999, a table with a long word">
        <PlayersPlaceCard {...MESSY} />
      </Specimen>
      <Specimen name="The book's bold, italic and underlined words (#2366): no tap, and no line that looks like a link's">
        <PlayersPlaceCard {...MARKED} />
      </Specimen>
      <Specimen name="At no place the reads name: Somewhere new">
        <PlayersPlaceCard {...BARE} here={null} />
      </Specimen>
    </BookFaces>
  );
}

/**
 * The layout page's players' card (`?placeCard=1`; `bare` nothing shown, `nameless` a section of a place not known, `messy`
 * long names and 999, `marks` the book's bold, italic and underlined words): the card's area as the players' page sets it, for the layout
 * checks and the pictures of the built part.
 */
export function PlayersPlaceCardLayoutPage({ state }: { state: string }) {
  const card = state === 'bare' ? BARE : state === 'nameless' ? WITH_NAMELESS : state === 'messy' ? MESSY : state === 'marks' ? MARKED : state === 'new' ? { ...BARE, here: null, knowledge: KNOWN } : SHOWN;
  return (
    <main className="gallery__map-page">
      <PlayersScenePage card={<PlayersPlaceCard {...card} />} />
    </main>
  );
}
