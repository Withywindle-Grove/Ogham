// Places from packs in the gallery (M8b slice 0, pull request 2; mockup design/mockups/places/01-place-picker.html):
// the picker's content (the tree of places, Near here, Recently visited, New place), its empty
// states, and the parts that draw a place's facts, watch and headed prose from its pack. Invented places only; nothing
// here writes. The old place card's specimens went with the card (#1693).
import type { ReactElement, ReactNode } from 'react';
import { PlacePickerBody } from '../app/PlacePicker.tsx';
import { PlaceFactLines, PlaceWatchBox, SectionWords } from '../app/PlaceFacts.tsx';
import { RuleText } from '../ui/RuleText.tsx';
import { ruleBlocks } from '../modules/expedition/placeRules.ts';
import { readPlaceFacts } from '../modules/expedition/placeFacts.ts';
import type { Place } from '../modules/expedition/placePlay.ts';
import type { PackPlace } from '../modules/expedition/placeTree.ts';

const fen = (entryId: string, name: string, type: string, parentId: string | null, extra: Partial<PackPlace> = {}): PackPlace => ({
  packId: 'pack-fen',
  packName: 'Fen Marches', // words: names
  packKind: 'homebrew',
  entryId,
  name,
  type,
  parentId,
  key: null,
  hex: null,
  settlement: false,
  terrain: null,
  ...extra,
});
const PLACES: PackPlace[] = [
  fen('region', 'The Long Fen', 'region', null), // words: names
  fen('hex-0412', 'Heron Isle', 'location', 'region', { key: '0412', hex: '0412', terrain: 'marsh' }), // words: names
  fen('heron-site', 'Heron Isle', 'area', 'hex-0412'), // words: names
  fen('chapel', 'The Sunken Chapel', 'area', 'hex-0412'), // words: names
  fen('reed-road', 'Along the Reed Road', 'area', 'hex-0412'), // words: names
  fen('hex-0413', 'Saltreach and the Eel Weirs', 'location', 'region', { key: '0413', hex: '0413' }), // words: names
  fen('saltreach', 'Saltreach', 'area', 'hex-0413', { settlement: true }), // words: names
  fen('fish-salt', 'Fish Market', 'building', 'saltreach'), // words: names
  fen('ford', "Marlow's Ford", 'area', 'hex-0413'), // words: names
  fen('fish-ford', 'Fish Market', 'building', 'ford'), // words: names
  { ...fen('stair', "The Fishers' Stair", 'room', null), packId: 'pack-abbey', packName: 'The Drowned Abbey', packKind: 'adventure' }, // words: names
];
const here: Place = {
  id: 'place-heron',
  campaignId: 'gallery',
  name: 'Heron Isle', // words: names
  description: '',
  notes: null,
  version: 1,
  notesVersion: 1,
  pack: { packId: 'pack-fen', entryId: 'hex-0412', type: 'location', parentId: 'region', key: '0412' },
  playersName: '',
  regionId: '',
  terrainId: 'marsh',
};
const RECENT: Place[] = [
  { ...here, id: 'place-salt', name: 'Saltreach', pack: { packId: 'pack-fen', entryId: 'saltreach', type: 'area', parentId: 'hex-0413', key: '' }, terrainId: '' },
  { ...here, id: 'place-camp', name: 'The Reed Camp with the Nine Drowned Steps and the Long Causeway', pack: null, terrainId: '' }, // words: names
];

// Hexes by the dozen under the region (a region pack's shape), so the tree shows "Show N more". // words: names
const MANY: PackPlace[] = [
  ...PLACES,
  ...Array.from({ length: 44 }, (_, i) => fen(`hex-${500 + i}`, `Hex ${500 + i} of the fen`, 'location', 'region', { key: String(500 + i), hex: String(500 + i) })),
];

// An adventure's Region: an Area that names an arrival place, and one that names none. // words: names
const ARRIVE: PackPlace[] = [
  fen('isle', 'Saltwick Island', 'region', null), // words: names
  fen('mill', 'The Sunken Mill', 'area', 'isle', { arrivalId: 'mill-0' }), // words: names
  fen('mill-0', 'Arrival', 'location', 'mill', { key: '0' }), // words: names
  fen('hole', 'Fenwick Hole', 'area', 'isle'), // words: names
  fen('pool', 'The Pool', 'location', 'hole'), // words: names
];

const none = () => undefined;

// December piece 2c: an invented river town as a pack writes it (pf-3 … pf-5). // words: names
const REEDMOUTH = readPlaceFacts({
  identity: 'A river town of reed-cutters and ferrymen, held by the [[npc:wardens|Heron Wardens]].', // words: names
  facts: [
    { lead: 'Inhabitants', text: '1,100 (a small town).' },
    { lead: 'Ruler', text: 'Warden Halewyn, for the Heron Wardens.' }, // words: names
    { lead: 'Religion', text: 'The Lantern rite.' }, // words: names
    { lead: 'Rumours', text: '[[table:reed-rumours|Reedmere rumours]], d20.' }, // words: names
  ],
  tableIds: ['town-day', 'reed-rumours'],
  gm: {
    sections: [
      { heading: 'The town', text: 'A hundred tarred roofs on stilts, a quay that floods each spring.' },
      { heading: "The Wardens' grip", text: 'They take a toll at the quay and an eel in ten.' }, // words: names
      { heading: 'A brewing trouble', text: 'The ferrymen have stopped paying.' },
    ],
  },
  settlement: { size: 'town', watch: { text: 'Six Wardens with poles and nets.', leads: [{ lead: 'Arrival on the scene', text: '2d6 rounds after a cry is raised.' }], statBlockId: 'heron-warden' } }, // words: names
});
// A place's rule in the book's words (dec-7 piece 3, 02-22).
const FALLING_IN = ruleBlocks({
  blocks: [
    { p: 'A character in the harbour’s water is cold at once and in danger within the turn.' },
    { h: 'Each turn in the water' },
    { lead: 'Swimming', p: 'A save, or the character becomes Exhausted.' },
    { list: ['A rope thrown from the jetty', 'A boat alongside', 'A friend in the water'] },
    { box: [{ p: 'The jetty’s ladder is rotten below the waterline.' }, { list: ['Climbing it: a save, or back in the water'] }], title: 'The old ladder' },
    { table: { title: 'Hauled out', columns: ['By', 'Takes'], rows: [['A rope from the jetty', '1 turn'], ['A boat alongside', 'At once']] } },
    { source: 'From your adventure: The Reed Marches, p. 40.' },
  ],
});
export function PlacesSpecimens({ Specimen }: { Specimen: (props: { name: string; children: ReactNode }) => ReactElement }) {
  return (
    <>
      <Specimen name="Place picker: the party's place is known: its path, Near here, Recently visited (a typed place says so, a long name wraps), New place">
        <PlacePickerBody places={PLACES} recent={RECENT} current={here} onPick={none} />
      </Specimen>
      <Specimen name="Place picker: no place yet: World open, a Region that goes in, a place of another pack">
        <PlacePickerBody places={PLACES} recent={[]} current={null} allowUnnamed onPick={none} />
      </Specimen>
      <Specimen name="Place picker: where to start: the level of the place picked, ticked; the hex first, what each place is at the end of its row">
        <PlacePickerBody places={PLACES} recent={[]} current={null} start picked={PLACES[8]!} onPick={none} />
      </Specimen>
      <Specimen name="Place picker: a Region of many hexes by map number, Show N more">
        <PlacePickerBody places={MANY} recent={[]} current={null} start picked={PLACES[1]!} onPick={none} />
      </Specimen>
      <Specimen name="Place picker: an Area with Arrive on its row">
        <PlacePickerBody places={ARRIVE} recent={[]} current={null} start picked={ARRIVE[1]!} onPick={none} />
      </Specimen>
      <Specimen name="Place picker: no packs with places; loading; offline">
        <PlacePickerBody places={[]} recent={[]} current={null} onPick={none} />
        <PlacePickerBody places={null} recent={[]} current={null} onPick={none} />
        <PlacePickerBody places={null} recent={[]} current={null} offline onPick={none} />
      </Specimen>
      <Specimen name="A town from its pack (2c): the facts as bold lead-ins, its headed prose in the book's words, the watch in its box">
        <PlaceFactLines facts={REEDMOUTH} />
        {REEDMOUTH.sections.map((section) => (
          <div key={section.heading}>
            <h4 className="label">{section.heading}</h4>
            <SectionWords section={section} />
          </div>
        ))}
        {REEDMOUTH.watch && <PlaceWatchBox watch={REEDMOUTH.watch} fightsAs="Heron warden" />}
      </Specimen>
      <Specimen name="A place's rule in the book's words (dec-7 piece 3): its list, its boxed aside (frame 7b), its table and source">
        <RuleText blocks={FALLING_IN} />
      </Specimen>
    </>
  );
}
