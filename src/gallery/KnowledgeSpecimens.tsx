// The Knowledge tab of the GM's Region sheet (page 97, 97-G68, approved 2026-12-22; #1742) in the component gallery, and
// on the layout page (`layout.html?knowledge=…`, src/testing/layoutHarness.tsx): the levels the party is in, narrowest
// first, each heading with its eye. It took the place of the old Knowledge sheet here (#1693). The words are invented,
// standing in for a book's at a real length; never a pack's.
import { useState, type ReactElement, type ReactNode } from 'react';
import { RegionSheet } from '../app/RegionSheet.tsx';
import type { RegionEyes } from '../app/regionEyes.tsx';
import { levelsAt } from '../modules/expedition/placeLevels.ts';
import type { ChainEntry } from '../modules/expedition/placeRules.ts';

type SpecimenPart = (props: { name: string; children: ReactNode }) => ReactElement;

const PLACE = 'The Drowned Harbour'; // words: names

const FACTS = [
  { lead: 'Tides', text: 'Two a day; the bar dries at low water.' },
  { lead: 'Law', text: 'None since the customs men left.' },
  { lead: 'Owed to', text: '[[npc:heron-wardens|The Heron Wardens]], in name.' },
];

const EVERYONE_KNOWS = {
  heading: 'What everyone knows',
  text: [
    'The harbour silted in a single winter. The old men say the river changed its mind; the harbourmaster’s ledger says only that the dredger was sold in the autumn and not replaced. By the thaw the bar stood dry at low water and no keel deeper than a ferry’s could cross it.',
    'The cog went down on the bar the same night the last customs men left. She was outward bound and laden, and nobody has claimed her. Her mast still shows at every tide, and the gulls will not sit on it.',
    'Since then the harbour has belonged to whoever is standing in it. The ferrymen cross by day. Nobody crosses at slack water.',
  ].join('\n'),
};

// Set out in the rule-text block shape (pf-18): its list is drawn as a list by the shared rule-text part.
const CARGO = {
  heading: 'The wreck’s cargo',
  text: {
    blocks: [
      { p: 'The manifest lists her cargo plainly, and the list is honest as far as it goes:' },
      {
        list: [
          'Forty tuns of marsh salt, in the forward hold, most of it spoiled.',
          'Twelve bales of reed-cloth, sound where the tar held.',
          'Ship’s stores for a month, long since taken by the ferrymen.',
          'One sealed chest, stowed aft, which the manifest does not name.',
        ],
      },
      { p: 'The chest is bound in green copper and has no lock that a key would fit. It is the reason she sailed at night.' },
    ],
  },
};

const TIDEWIFE = {
  heading: 'What the Tidewife wants',
  text: 'The Tidewife wants the chest. She cannot leave the water to fetch it, and she will not say what is in it; she will say only that it was promised her, and by whom.\nShe is seen on the bar at slack water and nowhere else.',
};

const LONG = {
  heading: 'What the ferrymen of the lower reach say to anyone who asks about the breakwater after dark',
  text: 'Nothing.',
};

const place = (entryId: string, name: string, data: Record<string, unknown> = {}): ChainEntry => ({ packId: 'pack-reed', entryId, name, data });
const harbour = (sections: readonly Record<string, unknown>[] = [EVERYONE_KNOWS, CARGO, TIDEWIFE], name = PLACE) => place('drowned-harbour', name, { type: 'area', facts: FACTS, gm: { sections } });

// A Location of the harbour, with its own knowledge and its Area's.
const LONG_PLACE = '9. The Harbourmaster’s Landing Stage below the Old Lantern Tower, Seaward Side'; // words: names
const LONG_AREA = 'The Drowned Harbour of the Lower Reach, below the Customs House and the Old Lantern Tower'; // words: names
const wreck = (name = '2. The Wreck') => // words: names
  place('the-wreck', name, {
    type: 'location',
    facts: [
      { lead: 'Sank', text: 'Nine winters ago, at night.' },
      { lead: 'Owned by', text: 'Nobody living.' },
    ],
    gm: { sections: [{ heading: 'Who strips her', text: 'Three ferrymen work the wreck by night and sell what they lift at the customs shed. Old Harl takes a third.' }] },
  });
const ANCHORAGE = place('the-anchorage', '0. The Anchorage', { type: 'location' }); // words: names
const FENWICK = place('fenwick', 'Fenwick Hole', { type: 'area' }); // words: names
const HOW_IT_SILTED = { heading: 'How the harbour silted', text: EVERYONE_KNOWS.text };
const AREA_KNOWS = [HOW_IT_SILTED, CARGO, TIDEWIFE];

// A room on a floor of an Area, with nothing of its own (it stood on the old sheet's page 67, 67-5 A).
const LOFT = place('grain-loft', '7. The Grain Loft', { type: 'room' }); // words: names
const LOWER_FLOOR = place('lower-floor', 'The Lower Floor', { type: 'floor' }); // words: names
const SUNKEN_MILL = place('sunken-mill', 'The Sunken Mill', { // words: names
  type: 'area',
  facts: [
    { lead: 'Water', text: 'Knee-deep on the lower floor; it rises a hand a day.' },
    { lead: 'Sound', text: 'The wheel still turns. Nothing is heard over it.' },
  ],
  gm: {
    sections: [
      { heading: 'Who drowned the mill', text: 'The miller’s debt was called in at midwinter. The sluice was opened that night, and the lower floor has been under water since.' },
      { heading: 'What walks the wheel room', text: 'It keeps to the wheel room while the wheel turns, and only then. Stop the wheel and it comes looking for whoever stopped it.' },
    ],
  },
});

/** Where the party is, for each state of the layout page: the place, then the places it sits in. */
const CHAINS: Record<string, readonly ChainEntry[]> = {
  '1': [harbour()],
  one: [harbour([CARGO])],
  empty: [FENWICK],
  area: [wreck(), harbour(AREA_KNOWS)],
  alone: [ANCHORAGE, harbour(AREA_KNOWS)],
  neither: [ANCHORAGE, FENWICK],
  long: [wreck(LONG_PLACE), harbour([LONG, ...AREA_KNOWS], LONG_AREA)],
  room: [LOFT, LOWER_FLOOR, SUNKEN_MILL],
};

/** The eyes as the place page gives them, the shares kept here: the widest place's first section shown to the players. */
function useEyes(chain: readonly ChainEntry[]): RegionEyes {
  const [shown, setShown] = useState<readonly string[]>([`${chain.at(-1)!.entryId}/0`]);
  return {
    section: (owner, section) => {
      const id = `${owner.entryId}/${section.at}`;
      const on = shown.includes(id);
      return {
        label: `Shown to the players: ${section.heading}`,
        shown: on,
        gmOnly: false,
        glowClass: (className) => className,
        onTap: () => setShown((was) => (on ? was.filter((s) => s !== id) : [...was, id])),
      };
    },
    rule: () => null,
    region: () => null,
    switchesComing: false,
    sectionsUnread: false,
    rulesUnread: false,
    sheet: null,
  };
}

function Region({ state, onClose = () => undefined, preview = false }: { state: string; onClose?: () => void; preview?: boolean }) {
  const chain = CHAINS[state] ?? CHAINS['1']!;
  return <RegionSheet levels={levelsAt(chain)} eyes={useEyes(chain)} onClose={onClose} preview={preview} />;
}

export function KnowledgeSpecimens({ Specimen }: { Specimen: SpecimenPart }) {
  return (
    <>
      <Specimen name="Region's Knowledge (97-G68): the short facts, then each headed section whole, its eye at the right; the first shown to the players">
        <Region preview state="1" />
      </Specimen>
      <Specimen name="A place with its own and its Area's: the narrowest first, a line between the two">
        <Region preview state="area" />
      </Specimen>
      <Specimen name="Long names, a long heading and a one-word section">
        <Region preview state="long" />
      </Specimen>
      <Specimen name="Nothing written">
        <Region preview state="empty" />
      </Specimen>
    </>
  );
}

/**
 * The layout page's Region sheet on Knowledge (`?knowledge=1`; `one` a lone section, `empty` nothing written, `area` a
 * Location with its own and its Area's, `alone` nothing of its own, `neither`, `long` long names, `room` a room on a
 * floor of an Area): the real sheet open over a stand-in page, a button to open it again.
 */
export function KnowledgeLayoutPage({ state }: { state: string }) {
  const [open, setOpen] = useState(true);
  return (
    <main className="gallery__map-page">
      <h1>{(CHAINS[state] ?? CHAINS['1']!)[0]!.name}</h1>
      <div>
        <button type="button" className="button-secondary" onClick={() => setOpen(true)}>
          Region
        </button>
      </div>
      {open && <Region state={state} onClose={() => setOpen(false)} />}
    </main>
  );
}
