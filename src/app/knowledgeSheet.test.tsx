// @vitest-environment jsdom
// A place's Knowledge sheet (dec-7 piece 6a; mc-33, mc-34, mc-40; mockup december/01 frames 7 and 7b), drawn and
// tapped. Read-only and the GM's alone; wired to no screen until 5b. Invented words only.
import { cleanup, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it } from 'vitest';
import { knowledgeSourceLine, readPlaceFacts } from '../modules/expedition/placeFacts.ts';
import type { PlaceSection } from '../modules/expedition/placeFacts.ts';
import { knowledgeParts, type KnowledgePart } from '../modules/expedition/placeKnowledge.ts';
import type { CurrentUser } from '../core/commands.ts';
import { createFakeDb, type FakeWorld } from '../testing/fakeDb.ts';
import type { LinkMark } from '../modules/library/linkMarks.ts';
import type { BookDetail } from './BookDetail.tsx';
import { KnowledgeSheet, useKnowledgeSharing, type KnowledgeSharing } from './KnowledgeSheet.tsx';

afterEach(cleanup);

const harbour = readPlaceFacts({
  facts: [
    { lead: 'Tides', text: 'Two a day.' },
    { lead: 'Owed to', text: '[[npc:heron-wardens|The Heron Wardens]], in name.' },
  ],
  tableIds: ['harbour-days'],
  settlement: { watch: { text: 'Six Wardens with poles.' } },
  gm: {
    sections: [
      { heading: 'What everyone knows', text: 'The harbour silted in a single winter. The old men say the river changed its mind; the ledger says the dredger was sold.\nNobody crosses at slack water.' },
      { heading: 'The wreck’s cargo', text: { blocks: [{ p: 'The manifest lists her cargo:' }, { list: ['Marsh salt', 'One sealed chest'] }] } },
    ],
  },
});
const source = knowledgeSourceLine('adventure', 'The Reed Marches', 'p. 38');

function open(facts = harbour) {
  render(<KnowledgeSheet placeName="The Drowned Harbour" facts={facts} source={source} onClose={() => undefined} />);
  return screen.getByRole('dialog', { name: 'The Drowned Harbour: Knowledge' });
}

describe('the Knowledge sheet', () => {
  // Purpose: the sheet opens with the place's facts showing, each section folded with its first line, and the source
  // line last; links read as their labels.
  it('opens with the facts showing and the sections folded with their first lines', () => {
    const sheet = open();
    expect(within(sheet).getByRole('group', { name: 'Facts' }).textContent).toContain('Owed to. The Heron Wardens, in name.');
    // Each section folded is one row, a single tap (KN1).
    expect(within(sheet).getAllByRole('button', { expanded: false })).toHaveLength(2);
    expect(within(sheet).queryAllByRole('button', { expanded: true })).toEqual([]);
    expect(within(sheet).getByText('The harbour silted in a single winter. The old men say the river changed its mind…')).toBeTruthy();
    expect(within(sheet).getByText('The manifest lists her cargo…')).toBeTruthy();
    expect(sheet.textContent).toContain('From your adventure: The Reed Marches, p. 38.');
  });

  // Purpose: a tap on a heading opens that section in place at full length, and opening a second leaves the first
  // open (several may be open at once).
  it('opens a section in place, and two may be open at once', async () => {
    const user = userEvent.setup();
    const sheet = open();
    await user.click(within(sheet).getByText('What everyone knows'));
    await user.click(within(sheet).getByText('The wreck’s cargo'));
    expect(within(sheet).getAllByRole('button', { expanded: true }).map((b) => b.getAttribute('aria-label'))).toEqual(['Fold What everyone knows', 'Fold The wreck’s cargo']);
    expect(within(sheet).getByText('Nobody crosses at slack water.')).toBeTruthy();
    // A section in blocks keeps its list, drawn by the shared rule-text part.
    const list = within(sheet).getByRole('list');
    expect(within(list).getAllByRole('listitem').map((li) => li.textContent)).toEqual(['Marsh salt', 'One sealed chest']);
  });

  // Purpose: a place with a lone section shows it open from the start.
  it('opens a lone section from the start', () => {
    const sheet = open(readPlaceFacts({ gm: { sections: [{ heading: 'Alone', text: 'Only this.' }] } }));
    expect(within(sheet).getByRole('button', { name: 'Fold Alone', expanded: true })).toBeTruthy();
    expect(within(sheet).getByText('Only this.')).toBeTruthy();
  });

  // Purpose: Knowledge carries no tables and no town watch (the lead's rulings); without the eyes' side (`sharing`) it
  // stays read-only, with no eye and no sharing line.
  it('shows no tables, no watch, and nothing to share', () => {
    const sheet = open();
    expect(sheet.textContent).not.toContain('Tables');
    expect(sheet.textContent).not.toContain('Six Wardens');
    expect(sheet.textContent).not.toMatch(/shared/i);
    // No eye: the buttons are the ✕ and the two folded rows.
    expect(within(sheet).queryAllByRole('switch')).toEqual([]);
    expect(within(sheet).getAllByRole('button').map((b) => b.getAttribute('aria-label') ?? b.getAttribute('aria-expanded'))).toEqual(['Close', 'false', 'false']);
  });

  // Purpose: a place with nothing written says so in one line, rather than an empty sheet.
  it('says so when the place has no knowledge', () => {
    const sheet = open(readPlaceFacts({}));
    expect(sheet.textContent).toContain('The pack gives no knowledge for this place.');
  });
});

// pw-5 (spec popups-wide, #297; page 55, frame 55-8 A): on the GM's place page a name a fact marks is the Link in text.
describe('a link in a fact (pw-5)', () => {
  const watch = readPlaceFacts({
    facts: [{ lead: 'Watch', text: 'Six [[statBlock:lantern-warden|Lantern Wardens]] under [[npc:captain-orla|Captain Orla]]; at night a [[statBlock:bog-lurker|Bog lurker]].' }],
  });
  const warden: BookDetail = { name: 'Lantern Warden', shown: { notes: ['Walks the quays with a lamp.'], descriptor: null, groups: [], abilities: [], rest: [], line: [] }, source: null };
  const lurker: BookDetail = { ...warden, name: 'Bog lurker' };
  const links = (link: LinkMark) => (link.id === 'lantern-warden' ? warden : link.id === 'bog-lurker' ? lurker : null);

  // Purpose: each name the page can open is its own link; one it can't (Captain Orla, not in the packs) stays plain
  // words, and a tap on a link opens that entry in the book entry pop-up, over the sheet.
  it('draws each name it can open as a link, and a tap opens its entry', async () => {
    const user = userEvent.setup();
    render(<KnowledgeSheet placeName="The Lantern Quays" facts={watch} source={null} links={links} onClose={() => undefined} />);
    const sheet = screen.getByRole('dialog', { name: 'The Lantern Quays: Knowledge' });
    const facts = within(sheet).getByRole('group', { name: 'Facts' });
    expect(within(facts).getAllByRole('link').map((l) => l.textContent)).toEqual(['Lantern Wardens', 'Bog lurker']);
    expect(facts.textContent).toBe('Watch. Six Lantern Wardens under Captain Orla; at night a Bog lurker.');
    await user.click(within(facts).getByRole('link', { name: 'Bog lurker' }));
    expect(screen.getByRole('dialog', { name: 'Bog lurker' })).toBeTruthy();
  });

  // Purpose: without the place page's links (any other use of the facts) the names stay plain words (scope: the GM's
  // place facts only).
  it('keeps the names plain where no links are given', () => {
    render(<KnowledgeSheet placeName="The Lantern Quays" facts={watch} source={null} onClose={() => undefined} />);
    expect(screen.queryAllByRole('link')).toEqual([]);
  });
});

// sf-13 (spec scene-pack, piece C; KN1, approved 2026-11-26): a Location's own knowledge under its name, then its Area's.
const WRECK = readPlaceFacts({
  facts: [{ lead: 'Sank', text: 'Nine winters ago, at night.' }],
  gm: { sections: [{ heading: 'Who strips her', text: 'Three ferrymen work the wreck by night.' }] },
});
const HARBOUR_AREA: KnowledgePart = {
  entryId: 'drowned-harbour',
  name: 'The Drowned Harbour',
  facts: readPlaceFacts({
    facts: [{ lead: 'Tides', text: 'Two a day; the bar dries at low water.' }],
    gm: {
      sections: [
        { heading: 'How the harbour silted', text: 'The harbour silted in a single winter.' },
        { heading: 'The wreck’s cargo', text: 'The manifest lists her cargo plainly.' },
      ],
    },
  }),
};
const NOTHING = readPlaceFacts({});

function atTheWreck(facts: ReturnType<typeof readPlaceFacts>, area: KnowledgePart | null, sharing: KnowledgeSharing | null = null) {
  render(<KnowledgeSheet placeName="2. The Wreck" facts={facts} area={area} source={source} sharing={sharing} onClose={() => undefined} />);
  return screen.getByRole('dialog', { name: '2. The Wreck: Knowledge' });
}

describe("a Location's Knowledge with its Area's (sf-13; KN1)", () => {
  // Purpose (KN1 B): the place's own knowledge stands under the place's name, then the Area's under the Area's name
  // and one quiet line; the sections in that order.
  it("shows its own under its name, then the Area's under the Area's name", () => {
    const sheet = atTheWreck(WRECK, HARBOUR_AREA);
    expect(within(sheet).getAllByRole('heading', { level: 3 }).map((h) => h.textContent)).toEqual(['2. The Wreck', 'The Drowned Harbour']);
    expect(sheet.textContent).toContain('The Area’s knowledge, at each of its places.');
    const text = sheet.textContent!;
    expect(text.indexOf('Sank.')).toBeLessThan(text.indexOf('Who strips her'));
    expect(text.indexOf('Who strips her')).toBeLessThan(text.indexOf('The Drowned Harbour'));
    expect(text.indexOf('Tides.')).toBeGreaterThan(text.indexOf('The Drowned Harbour'));
    expect([...sheet.querySelectorAll('.place-facts__fold-heading')].map((h) => h.textContent)).toEqual(['Who strips her', 'How the harbour silted', 'The wreck’s cargo']);
    expect(sheet.textContent).not.toContain('Nothing written for this place alone.');
  });

  // Purpose (KN1 A): a Location with nothing of its own says so in one line, then shows the Area's knowledge.
  it('says "Nothing written for this place alone." and then the Area\'s', () => {
    const sheet = atTheWreck(NOTHING, HARBOUR_AREA);
    expect(within(sheet).getAllByRole('heading', { level: 3 }).map((h) => h.textContent)).toEqual(['The Drowned Harbour']);
    const text = sheet.textContent!;
    expect(text.indexOf('Nothing written for this place alone.')).toBeGreaterThan(-1);
    expect(text.indexOf('Nothing written for this place alone.')).toBeLessThan(text.indexOf('The Drowned Harbour'));
  });

  // Purpose (KN1 C): a Location whose Area has nothing either says so in one line; never a blank sheet.
  it('says so in one line when neither has knowledge', () => {
    const sheet = atTheWreck(NOTHING, { ...HARBOUR_AREA, facts: NOTHING });
    expect(sheet.textContent).toContain('The pack gives no knowledge for this place, or for a place it is in.');
    expect(within(sheet).queryAllByRole('heading', { level: 3 })).toEqual([]);
  });

  // Purpose (sitting C of loop 4, ⚑ 8; KN1 B): a lone section starts open counted per part: the place's one section
  // opens while its Area's two stay folded; an Area's one section opens under a place with none, and under a place with
  // one of its own both open.
  it('opens a lone section per part', () => {
    const openOnes = (sheet: HTMLElement) => within(sheet).queryAllByRole('button', { expanded: true }).map((b) => b.getAttribute('aria-label'));
    expect(openOnes(atTheWreck(WRECK, HARBOUR_AREA))).toEqual(['Fold Who strips her']);
    cleanup();
    const oneArea: KnowledgePart = { ...HARBOUR_AREA, facts: readPlaceFacts({ gm: { sections: [{ heading: 'How the harbour silted', text: 'In a single winter.' }] } }) };
    expect(openOnes(atTheWreck(NOTHING, oneArea))).toEqual(['Fold How the harbour silted']);
    cleanup();
    expect(openOnes(atTheWreck(WRECK, oneArea))).toEqual(['Fold Who strips her', 'Fold How the harbour silted']);
  });

  // Purpose: a Location whose Area has nothing keeps its own knowledge as before, with no headings.
  it("keeps its own as before when the Area has nothing", () => {
    const sheet = atTheWreck(WRECK, { ...HARBOUR_AREA, facts: NOTHING });
    expect(within(sheet).queryAllByRole('heading', { level: 3 })).toEqual([]);
    expect(sheet.textContent).toContain('Who strips her');
  });
});

describe("the Knowledge sheet's eyes (P4, p4s-2; sf-13, KN1)", () => {
  function withEyes(shared: [string, number][]) {
    const taps: [string, boolean, string][] = [];
    const sharing: KnowledgeSharing = {
      sharedLine: (section: PlaceSection, from) => (shared.some(([f, at]) => f === from && at === section.at) ? 'Shared with the party: all of The Drowned Harbour, turn 9.' : null),
      notShared: 'Not shared. A share reaches the party at every place in The Drowned Harbour.',
      onEye: (section, share, from) => taps.push([section.heading, share, from]),
    };
    return { sheet: atTheWreck(WRECK, HARBOUR_AREA, sharing), taps };
  }

  // Purpose (KN1): a folded section is one row with the chevron and no eye, so a slip beside the fold shares nothing; a
  // folded shared section says so under its first line; the foot counts the shared sections of both parts. The
  // place's lone section starts open (⚑ 8), so its eye is the only one.
  it('draws no eye on a folded section, the shared line, and the count', () => {
    const { sheet } = withEyes([['area', 0]]);
    expect(within(sheet).getAllByRole('switch').map((e) => e.getAttribute('aria-label'))).toEqual(['Share with the party: Who strips her']);
    expect(within(sheet).getAllByText('Shared with the party: all of The Drowned Harbour, turn 9.')).toHaveLength(1);
    // Only the open section says it is not shared; the folded ones say nothing of it.
    expect(within(sheet).getAllByText(/^Not shared\./)).toHaveLength(1);
    expect(sheet.textContent).toContain('1 of 3 sections shared.');
  });

  // Purpose (KN1, "Yes, per section"): unfolded, a section's own heading carries its eye, and the line under its words
  // says how far a share reaches; a tap on that eye shares that one section, named by its own part, and leaves the
  // fold open; a second section opened carries its own eye.
  it("puts the eye on an unfolded section's heading, and shares that section alone", async () => {
    const user = userEvent.setup();
    const { sheet, taps } = withEyes([['area', 0]]);
    await user.click(within(sheet).getByText('The wreck’s cargo'));
    const eye = within(sheet).getByRole('switch', { name: /The wreck’s cargo/ });
    expect([eye.getAttribute('aria-label'), eye.getAttribute('aria-checked')]).toEqual(['Share with the party: The wreck’s cargo', 'false']);
    // Under each open section not shared (the place's own, open from the start, and this one).
    expect(within(sheet).getAllByText('Not shared. A share reaches the party at every place in The Drowned Harbour.')).toHaveLength(2);
    await user.click(eye);
    expect(taps).toEqual([['The wreck’s cargo', true, 'area']]);
    expect(within(sheet).getAllByRole('button', { expanded: true }).map((b) => b.getAttribute('aria-label'))).toEqual(['Fold Who strips her', 'Fold The wreck’s cargo']);
    await user.click(within(sheet).getByText('How the harbour silted'));
    const eyes = within(sheet).getAllByRole('switch');
    expect(eyes.map((e) => [e.getAttribute('aria-label'), e.getAttribute('aria-checked')])).toEqual([
      ['Share with the party: Who strips her', 'false'],
      ['Shared with the party: How the harbour silted', 'true'],
      ['Share with the party: The wreck’s cargo', 'false'],
    ]);
    await user.click(eyes[1]!);
    expect(taps.at(-1)).toEqual(['How the harbour silted', false, 'area']);
    // The place's own section (open from the start, ⚑ 8) shares under its own part.
    await user.click(within(sheet).getByRole('switch', { name: 'Share with the party: Who strips her' }));
    expect(taps.at(-1)).toEqual(['Who strips her', true, 'own']);
  });

  // Purpose (KN1): an open section's chevron is its own "Fold" button; a tap folds the section again, its eye going
  // with its words, and the focus stays on the row that takes its place.
  it('folds again on its chevron, taking the eye away', async () => {
    const user = userEvent.setup();
    const { sheet } = withEyes([]);
    // The place's lone section starts open (⚑ 8), its eye on its heading.
    expect(within(sheet).getAllByRole('switch')).toHaveLength(1);
    await user.click(within(sheet).getByRole('button', { name: 'Fold Who strips her' }));
    expect(within(sheet).queryAllByRole('switch')).toEqual([]);
    expect(document.activeElement?.textContent).toMatch(/^Who strips her/);
    await user.click(within(sheet).getByText('Who strips her'));
    expect(within(sheet).getAllByRole('switch')).toHaveLength(1);
    expect(document.activeElement?.getAttribute('aria-label')).toBe('Fold Who strips her');
  });
});

describe('the Knowledge sheet at a room on a floor in an Area (fxl-3; FX4; frames 67-5 A, 67-12 A)', () => {
  const MILL = { entryId: 'sunken-mill', name: 'The Sunken Mill', data: { type: 'area', facts: [{ lead: 'Water', text: 'Knee-deep on the lower floor.' }], gm: { sections: [{ heading: 'Who drowned the mill', text: 'The miller’s debt was called in at midwinter.' }, { heading: 'What walks the wheel room', text: 'It keeps to the wheel room while the wheel turns.' }] } } };
  const LOWER = { entryId: 'lower-floor', name: 'The Lower Floor', data: { type: 'floor', parentId: 'sunken-mill' } };
  const LOFT = { entryId: 'grain-loft', name: '7. The Grain Loft', data: { type: 'room', parentId: 'lower-floor', gm: { sections: [{ heading: 'Under the sacks', text: 'A trap to the wheel room.' }] } } };

  function Loft({ world, gmId, campaign, areaName = MILL.name }: { world: FakeWorld; gmId: string; campaign: string; areaName?: string }) {
    const own = readPlaceFacts(LOFT.data);
    const parts = knowledgeParts(own, [LOFT, LOWER, { ...MILL, name: areaName }]);
    const sharing = useKnowledgeSharing({
      db: world.db,
      user: { id: gmId, roles: { [campaign]: 'gm' } } as unknown as CurrentUser,
      campaignId: campaign,
      group: 1,
      groupLabel: null,
      place: { packId: 'pack-mill', entryId: LOFT.entryId },
      area: parts.area ? { entryId: parts.area.entryId, name: parts.area.name } : null,
      reach: parts.reach,
      turns: null,
      open: true,
    });
    return <KnowledgeSheet placeName={LOFT.name} facts={own} area={parts.area} source={null} sharing={sharing} onClose={() => undefined} />;
  }

  // Purpose: at a room two levels inside its Area the sheet shows the room's own part, then the Area's under the Area's
  // name, each section with its eye; the Area's shared section names the Area as its reach, and so does an open one of
  // the Area's not shared, while the room's own names its parent, the floor, as built (SB-8; G-294).
  it("shows the room's own, then the Area's, each line naming its own reach", async () => {
    const user = userEvent.setup();
    const world = createFakeDb();
    const gmId = world.addPerson('wren@mill.example', 'Wren');
    const campaign = world.addCampaign('The Wet Year', gmId);
    world.signInAs(gmId);
    world.tables.knowledge_shares.push({ id: 'share-1', campaign_id: campaign, group_number: 1, pack_id: 'pack-mill', entry_id: 'sunken-mill', section_at: 0, heading: 'Who drowned the mill', body: '', shared: true, shared_clock: 0, place_name: 'The Sunken Mill', undone: false, updated_at: '2026-12-05T10:00:00Z', created_at: '2026-12-05T10:00:00Z' } as never);
    render(<Loft world={world} gmId={gmId} campaign={campaign} />);
    const sheet = screen.getByRole('dialog', { name: '7. The Grain Loft: Knowledge' });
    expect(within(sheet).getAllByRole('heading', { level: 3 }).map((h) => h.textContent)).toEqual(['7. The Grain Loft', 'The Sunken Mill']);
    expect(await within(sheet).findByText('Shared with the party: all of The Sunken Mill.')).toBeTruthy();
    // The room's lone own section starts open (⚑ 8), its line naming the floor.
    expect(within(sheet).getByText('Not shared. A share reaches the party at every place in The Lower Floor.')).toBeTruthy();
    await user.click(within(sheet).getByText('What walks the wheel room'));
    expect(within(sheet).getByText('Not shared. A share reaches the party at every place in The Sunken Mill.')).toBeTruthy();
    expect(within(sheet).getAllByRole('switch').map((e) => e.getAttribute('aria-label'))).toEqual(['Share with the party: Under the sacks', 'Share with the party: What walks the wheel room']);
    expect(sheet.textContent).toContain('1 of 3 sections shared.');
  });

  // Purpose (messy data): with a long Area name, the Area's heading and both of its lines carry the name whole.
  it("keeps a long Area name whole in the Area's lines", async () => {
    const user = userEvent.setup();
    const world = createFakeDb();
    const gmId = world.addPerson('wren@mill.example', 'Wren');
    const campaign = world.addCampaign('The Wet Year', gmId);
    world.signInAs(gmId);
    world.tables.knowledge_shares.push({ id: 'share-1', campaign_id: campaign, group_number: 1, pack_id: 'pack-mill', entry_id: 'sunken-mill', section_at: 0, heading: 'Who drowned the mill', body: '', shared: true, shared_clock: 0, place_name: 'The Sunken Mill', undone: false, updated_at: '2026-12-05T10:00:00Z', created_at: '2026-12-05T10:00:00Z' } as never);
    const long = 'The Sunken Mill of the Lower Fen, below the Old Sluice Gate and the Miller’s Bridge';
    render(<Loft world={world} gmId={gmId} campaign={campaign} areaName={long} />);
    const sheet = screen.getByRole('dialog', { name: '7. The Grain Loft: Knowledge' });
    expect(within(sheet).getAllByRole('heading', { level: 3 }).map((h) => h.textContent)).toEqual(['7. The Grain Loft', long]);
    expect(await within(sheet).findByText(`Shared with the party: all of ${long}.`)).toBeTruthy();
    await user.click(within(sheet).getByText('What walks the wheel room'));
    expect(within(sheet).getByText(`Not shared. A share reaches the party at every place in ${long}.`)).toBeTruthy();
    expect(within(sheet).getByText('Not shared. A share reaches the party at every place in The Lower Floor.')).toBeTruthy();
  });
});
