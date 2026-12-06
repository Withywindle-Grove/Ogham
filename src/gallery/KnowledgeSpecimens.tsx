// A place's Knowledge (plan dec-7 piece 6a; mc-33, mc-34, mc-40; mockup december/01 frames 7 and 7b) in the component
// gallery, and on the layout page (`layout.html?knowledge=…`, src/testing/layoutHarness.tsx). The words are invented,
// standing in for a book's at a real length (the mockup's own example); never a pack's. Wired to no screen until 5b.
// New pictures for Design.
import { useState, type ReactElement, type ReactNode } from 'react';
import { KnowledgeSheet, type KnowledgeFrom, type KnowledgeSharing } from '../app/KnowledgeSheet.tsx';
import { knowledgeSourceLine, readPlaceFacts, type PlaceFacts } from '../modules/expedition/placeFacts.ts';
import { knowledgeParts, notSharedLine, sharedWithLine, type KnowledgePart, type TurnClock } from '../modules/expedition/placeKnowledge.ts';

type SpecimenPart = (props: { name: string; children: ReactNode }) => ReactElement;

const PLACE = 'The Drowned Harbour'; // words: names
const MADE_BY_HAND = 'Fenwick Hole'; // words: names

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

/** The harbour's knowledge as its pack would carry it, read by the same reader the place card uses. */
export const harbourKnowledge = (sections: readonly Record<string, unknown>[] = [EVERYONE_KNOWS, CARGO, TIDEWIFE]): PlaceFacts =>
  readPlaceFacts({ facts: FACTS, gm: { sections } });

const SOURCE = knowledgeSourceLine('adventure', 'The Reed Marches', 'p. 38'); // words: names
const NO_PAGE = knowledgeSourceLine('adventure', 'The Reed Marches', undefined); // words: names
const NOTHING: PlaceFacts = readPlaceFacts({});

// sf-13 (spec scene-pack, piece C; page 44, frame KN1, approved 2026-11-26): a Location of the harbour, with its own
// knowledge and its Area's.
const WRECK = '2. The Wreck'; // words: names
const ANCHORAGE = '0. The Anchorage'; // words: names
const LONG_PLACE = '9. The Harbourmaster’s Landing Stage below the Old Lantern Tower, Seaward Side'; // words: names
const LONG_AREA = 'The Drowned Harbour of the Lower Reach, below the Customs House and the Old Lantern Tower'; // words: names
const WRECK_KNOWS = readPlaceFacts({
  facts: [
    { lead: 'Sank', text: 'Nine winters ago, at night.' },
    { lead: 'Owned by', text: 'Nobody living.' },
  ],
  gm: { sections: [{ heading: 'Who strips her', text: 'Three ferrymen work the wreck by night and sell what they lift at the customs shed. Old Harl takes a third.' }] },
});
const HOW_IT_SILTED = { heading: 'How the harbour silted', text: EVERYONE_KNOWS.text };
const harbourArea = (name = PLACE): KnowledgePart => ({ entryId: 'drowned-harbour', name, facts: harbourKnowledge([HOW_IT_SILTED, CARGO, TIDEWIFE]) });
const NO_AREA_KNOWLEDGE: KnowledgePart = { entryId: 'fenwick', name: MADE_BY_HAND, facts: NOTHING };
const ADVENTURE = knowledgeSourceLine('adventure', 'Saltwick Island', 'p. 10'); // words: names

/** An expedition's turns, so a share at TURN_9 reads "turn 9" as the strip counts it. */
const TURNS: TurnClock = { startedAt: 0, step: { value: 1, unit: 'turn' }, units: { turn: 600, hour: 3600, day: 86400 } };
const TURN_9 = 600 * 8;

/**
 * The eyes as the place page gives them, the shares kept here: the Area's first section shared at turn 9. An Area's
 * sections name `areaReach` where given (fxl-3: a room on a floor names the floor for its own, the Area for the Area's).
 */
function useSharing(reach: string, first: [KnowledgeFrom, number][] = [['area', 0]], areaReach?: string): KnowledgeSharing {
  const [shared, setShared] = useState(first);
  const has = (from: KnowledgeFrom, at: number | undefined) => shared.some(([f, a]) => f === from && a === at);
  const reachOf = (from: KnowledgeFrom) => (from === 'area' && areaReach ? areaReach : reach);
  return {
    sharedLine: (s, from) => (has(from, s.at) ? sharedWithLine(TURN_9, TURNS, null, reachOf(from)) : null),
    notShared: notSharedLine(reach),
    ...(areaReach ? { notSharedArea: notSharedLine(areaReach) } : {}),
    onEye: (s, on, from) => setShared((was) => (on ? [...was, [from, s.at ?? -1]] : was.filter(([f, a]) => !(f === from && a === s.at)))),
  };
}

function Kn1({ state }: { state: 'own' | 'alone' | 'neither' | 'long' }) {
  const reach = state === 'long' ? LONG_AREA : state === 'neither' ? MADE_BY_HAND : PLACE;
  const sharing = useSharing(reach);
  if (state === 'neither') return <KnowledgeSheet preview placeName={MADE_BY_HAND} facts={NOTHING} area={NO_AREA_KNOWLEDGE} source={null} sharing={sharing} onClose={() => undefined} />;
  const name = state === 'alone' ? ANCHORAGE : state === 'long' ? LONG_PLACE : WRECK;
  return <KnowledgeSheet preview placeName={name} facts={state === 'alone' ? NOTHING : WRECK_KNOWS} area={harbourArea(state === 'long' ? LONG_AREA : PLACE)} source={ADVENTURE} sharing={sharing} onClose={() => undefined} />;
}

export function KnowledgeSpecimens({ Specimen }: { Specimen: SpecimenPart }) {
  return (
    <>
      <Specimen name="Knowledge as it opens: the facts open; each section folded under its heading with the book’s first line; the source last">
        <KnowledgeSheet preview placeName={PLACE} facts={harbourKnowledge()} source={SOURCE} onClose={() => undefined} />
      </Specimen>
      <Specimen name="Knowledge: a lone section starts open, its list set out by the shared rule-text part">
        <KnowledgeSheet preview placeName={PLACE} facts={harbourKnowledge([CARGO])} source={SOURCE} onClose={() => undefined} />
      </Specimen>
      <Specimen name="Knowledge: a long heading, a one-line section, no page in the source; and a place with nothing written">
        <KnowledgeSheet preview placeName={PLACE} facts={harbourKnowledge([LONG, TIDEWIFE])} source={NO_PAGE} onClose={() => undefined} />
        <KnowledgeSheet preview placeName={MADE_BY_HAND} facts={NOTHING} source={null} onClose={() => undefined} />
      </Specimen>
      <Specimen name="Knowledge at a Location (sf-13, KN1 B): its own under its name, then the Area’s under the Area’s name and one quiet line; the Area’s first section shared; no eye while folded">
        <Kn1 state="own" />
      </Specimen>
      <Specimen name="Knowledge at a Location with nothing of its own (KN1 A), and one whose Area has nothing either (KN1 C)">
        <Kn1 state="alone" />
        <Kn1 state="neither" />
      </Specimen>
    </>
  );
}

/**
 * The layout page's Knowledge (`?knowledge=1`; `one` a lone section, `empty` nothing written): the real sheet open over
 * a stand-in page, a button to open it again. For the layout checks and the pictures of the built part.
 */
export function KnowledgeLayoutPage({ state }: { state: string }) {
  const [open, setOpen] = useState(true);
  // fxl-3 (FX4; frames 67-5 A, 67-12 A): `room` a room on a floor of an Area, its part found by the app's own rule.
  if (state === 'room')
    return (
      <main className="gallery__map-page">
        <RoomPage open={open} onOpen={setOpen} />
      </main>
    );
  // sf-13 (KN1): `area` a Location with its own and its Area's, `alone` nothing of its own, `neither`, `long` long names.
  if (state === 'area' || state === 'alone' || state === 'neither' || state === 'long')
    return (
      <main className="gallery__map-page">
        <Kn1Page state={state === 'area' ? 'own' : state} open={open} onOpen={setOpen} />
      </main>
    );
  const facts = state === 'empty' ? NOTHING : state === 'one' ? harbourKnowledge([CARGO]) : harbourKnowledge();
  return (
    <main className="gallery__map-page">
      <h1>{PLACE}</h1>
      <p>A silted harbour of five spots.</p>
      <div>
        <button type="button" className="button-secondary" onClick={() => setOpen(true)}>
          Knowledge
        </button>
      </div>
      {open && <KnowledgeSheet placeName={PLACE} facts={facts} source={state === 'empty' ? null : SOURCE} onClose={() => setOpen(false)} />}
    </main>
  );
}

// fxl-3 (spec fixes-loop, FX4; page 67, frames 67-5 A and 67-12 A, approved 2026-12-05): a room on a floor of an Area,
// with nothing of its own; the Area's part is found by `knowledgeParts`, two levels up.
const MILL = 'The Sunken Mill'; // words: names
const LOFT = { entryId: 'grain-loft', name: '7. The Grain Loft', data: { type: 'room', parentId: 'lower-floor' } }; // words: names
const LOWER_FLOOR = { entryId: 'lower-floor', name: 'The Lower Floor', data: { type: 'floor', parentId: 'sunken-mill' } }; // words: names
const SUNKEN_MILL = {
  entryId: 'sunken-mill',
  name: MILL,
  data: {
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
  },
};
const MILL_SOURCE = knowledgeSourceLine('adventure', MILL, 'p. 4');

/** The layout page's sheet at a room (67-5 A): the Area's first section shared at turn 9, each part's line its own reach. */
function RoomPage({ open, onOpen }: { open: boolean; onOpen: (open: boolean) => void }) {
  const parts = knowledgeParts(NOTHING, [LOFT, LOWER_FLOOR, SUNKEN_MILL]);
  const sharing = useSharing(parts.reach ?? '', [['area', 0]], parts.area?.name);
  return (
    <>
      <h1>{LOFT.name}</h1>
      <div>
        <button type="button" className="button-secondary" onClick={() => onOpen(true)}>
          Knowledge
        </button>
      </div>
      {open && <KnowledgeSheet placeName={LOFT.name} facts={NOTHING} area={parts.area} source={MILL_SOURCE} sharing={sharing} onClose={() => onOpen(false)} />}
    </>
  );
}

/** The layout page's KN1 sheet, open over the page (not drawn in place), with its eyes. */
function Kn1Page({ state, open, onOpen }: { state: 'own' | 'alone' | 'neither' | 'long'; open: boolean; onOpen: (open: boolean) => void }) {
  const reach = state === 'long' ? LONG_AREA : state === 'neither' ? MADE_BY_HAND : PLACE;
  const sharing = useSharing(reach);
  const name = state === 'alone' ? ANCHORAGE : state === 'long' ? LONG_PLACE : state === 'neither' ? MADE_BY_HAND : WRECK;
  const facts = state === 'own' || state === 'long' ? WRECK_KNOWS : NOTHING;
  const area = state === 'neither' ? NO_AREA_KNOWLEDGE : harbourArea(state === 'long' ? LONG_AREA : PLACE);
  return (
    <>
      <h1>{name}</h1>
      <div>
        <button type="button" className="button-secondary" onClick={() => onOpen(true)}>
          Knowledge
        </button>
      </div>
      {open && <KnowledgeSheet placeName={name} facts={facts} area={area} source={state === 'neither' ? null : ADVENTURE} sharing={sharing} onClose={() => onOpen(false)} />}
    </>
  );
}
