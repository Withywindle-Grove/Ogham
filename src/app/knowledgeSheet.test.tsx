// @vitest-environment jsdom
// The Knowledge tab of the GM's Region sheet (page 97, 97-G68; #1742), drawn and tapped alone; on the Scene's page it is
// tested in gmPlacePage.test.tsx. It took the place of the old Knowledge sheet, whose folds, share lines and count went
// with it (#1693; rgs-1, rgs-2). Invented words only.
import { cleanup, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it } from 'vitest';
import { levelsAt } from '../modules/expedition/placeLevels.ts';
import type { ChainEntry } from '../modules/expedition/placeRules.ts';
import type { CurrentUser } from '../core/commands.ts';
import { createFakeDb, type FakeWorld } from '../testing/fakeDb.ts';
import type { LinkMark } from '../modules/library/linkMarks.ts';
import { ToastHost } from '../ui/ToastHost.tsx';
import type { BookDetail } from './BookDetail.tsx';
import type { FactLinks } from './PlaceFacts.tsx';
import { useRegionEyes, type RegionEyes } from './regionEyes.tsx';
import { RegionSheet } from './RegionSheet.tsx';

afterEach(cleanup);

const place = (entryId: string, name: string, data: Record<string, unknown>): ChainEntry => ({ packId: 'pack-reed', entryId, name, data });

const harbour = place('drowned-harbour', 'The Drowned Harbour', {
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

/** Eyes not read yet: none is drawn. */
const NO_EYES: RegionEyes = { section: () => null, rule: () => null, region: () => null, switchesComing: false, sectionsUnread: false, rulesUnread: false, sheet: null };

/** The Region sheet where the party is: the place first, then the places it sits in. */
function open(chain: readonly ChainEntry[] = [harbour], eyes = NO_EYES, links?: FactLinks) {
  render(<RegionSheet levels={levelsAt(chain)} eyes={eyes} links={links} onClose={() => undefined} />);
  return screen.getByRole('dialog', { name: 'Region' });
}

describe("the Region sheet's Knowledge", () => {
  // Purpose: the sheet opens with the place's facts showing and every section whole under its heading, with no tap;
  // links read as their labels.
  it('opens with the facts showing and every section whole', () => {
    const sheet = open();
    expect(within(sheet).getByRole('group', { name: 'Facts' }).textContent).toContain('Owed to. The Heron Wardens, in name.');
    // One region alone: its name is no heading, and its sections move up a level (#2452).
    expect(within(sheet).getAllByRole('heading').map((h) => [h.tagName, h.textContent])).toEqual([['H3', 'What everyone knows'], ['H3', 'The wreck’s cargo']]);
    expect(within(sheet).getByText('The harbour silted in a single winter. The old men say the river changed its mind; the ledger says the dredger was sold.')).toBeTruthy();
    expect(within(sheet).getByText('Nobody crosses at slack water.')).toBeTruthy();
    // A section in blocks keeps its list, drawn by the shared rule-text part.
    const list = within(sheet).getByRole('list');
    expect(within(list).getAllByRole('listitem').map((li) => li.textContent)).toEqual(['Marsh salt', 'One sealed chest']);
  });

  // Purpose: a lone section stands whole, as several do.
  it('shows a lone section whole', () => {
    const sheet = open([place('alone', 'Fenwick Hole', { gm: { sections: [{ heading: 'Alone', text: 'Only this.' }] } })]);
    expect(within(sheet).getByRole('heading', { name: 'Alone' })).toBeTruthy();
    expect(within(sheet).getByText('Only this.')).toBeTruthy();
  });

  // Purpose: Knowledge carries no tables and no town watch (the lead's rulings); while the eyes are not read it stays
  // read-only, with no eye.
  it('shows no tables, no watch, and no eye while the eyes are not read', () => {
    const sheet = open();
    expect(sheet.textContent).not.toContain('Tables');
    expect(sheet.textContent).not.toContain('Six Wardens');
    expect(sheet.textContent).not.toMatch(/shared/i);
    expect(within(sheet).queryAllByRole('switch')).toEqual([]);
    // The buttons are the two tabs and the ✕.
    expect(within(sheet).getAllByRole('button').map((b) => b.getAttribute('aria-label') ?? b.textContent).sort()).toEqual(['Close', 'Knowledge', 'Rules']);
  });

  // Purpose: a place with nothing written says so in one line, rather than an empty sheet.
  it('says so when the place has no knowledge', () => {
    const sheet = open([place('empty', 'Fenwick Hole', {})]);
    expect(sheet.textContent).toContain('The book has no knowledge for this region.');
  });
});

// pw-5 (spec popups-wide, #297; page 55, frame 55-8 A): on the GM's place page a name a fact marks is the Link in text.
describe('a link in a fact (pw-5)', () => {
  const watch = place('lantern-quays', 'The Lantern Quays', {
    facts: [{ lead: 'Watch', text: 'Six [[statBlock:lantern-warden|Lantern Wardens]] under [[npc:captain-orla|Captain Orla]]; at night a [[statBlock:bog-lurker|Bog lurker]].' }],
  });
  const warden: BookDetail = { name: 'Lantern Warden', shown: { notes: ['Walks the quays with a lamp.'], descriptor: null, groups: [], abilities: [], rest: [], line: [] }, source: null };
  const lurker: BookDetail = { ...warden, name: 'Bog lurker' };
  const links = (link: LinkMark) => (link.id === 'lantern-warden' ? warden : link.id === 'bog-lurker' ? lurker : null);

  // Purpose: each name the page can open is its own link; one it can't (Captain Orla, not in the packs) stays plain
  // words, and a tap on a link opens that entry in the book entry pop-up, over the sheet.
  it('draws each name it can open as a link, and a tap opens its entry', async () => {
    const user = userEvent.setup();
    const sheet = open([watch], NO_EYES, links);
    const facts = within(sheet).getByRole('group', { name: 'Facts' });
    expect(within(facts).getAllByRole('link').map((l) => l.textContent)).toEqual(['Lantern Wardens', 'Bog lurker']);
    expect(facts.textContent).toBe('Watch. Six Lantern Wardens under Captain Orla; at night a Bog lurker.');
    await user.click(within(facts).getByRole('link', { name: 'Bog lurker' }));
    expect(screen.getByRole('dialog', { name: 'Bog lurker' })).toBeTruthy();
  });

  // Purpose: without the place page's links (any other use of the facts) the names stay plain words (scope: the GM's
  // place facts only).
  it('keeps the names plain where no links are given', () => {
    expect(open([watch]).textContent).toContain('Six Lantern Wardens under Captain Orla');
    expect(screen.queryAllByRole('link')).toEqual([]);
  });
});

// A Location of the harbour and its Area.
const WRECK = place('the-wreck', '2. The Wreck', {
  facts: [{ lead: 'Sank', text: 'Nine winters ago, at night.' }],
  gm: { sections: [{ heading: 'Who strips her', text: 'Three ferrymen work the wreck by night.' }] },
});
const HARBOUR_AREA = place('drowned-harbour', 'The Drowned Harbour', {
  facts: [{ lead: 'Tides', text: 'Two a day; the bar dries at low water.' }],
  gm: {
    sections: [
      { heading: 'How the harbour silted', text: 'The harbour silted in a single winter.' },
      { heading: 'The wreck’s cargo', text: 'The manifest lists her cargo plainly.' },
    ],
  },
});

describe("a Location's Knowledge with its Area's (97-G68)", () => {
  // Purpose: the place's own knowledge stands under the place's name, then the Area's under the Area's name; the
  // sections in that order, each part's facts before its sections.
  it("shows its own under its name, then the Area's under the Area's name", () => {
    const sheet = open([WRECK, HARBOUR_AREA]);
    expect(within(sheet).getAllByRole('heading', { level: 3 }).map((h) => h.textContent)).toEqual(['2. The Wreck', 'The Drowned Harbour']);
    const text = sheet.textContent!;
    expect(text.indexOf('Sank.')).toBeGreaterThan(-1);
    expect(text.indexOf('Sank.')).toBeLessThan(text.indexOf('Who strips her'));
    expect(text.indexOf('Who strips her')).toBeLessThan(text.indexOf('The Drowned Harbour'));
    expect(text.indexOf('Tides.')).toBeGreaterThan(text.indexOf('The Drowned Harbour'));
    expect(within(sheet).getAllByRole('heading', { level: 4 }).map((h) => h.textContent)).toEqual(['Who strips her', 'How the harbour silted', 'The wreck’s cargo']);
  });

  // Purpose (#2452): a Location with nothing of its own has no part, and no empty heading: the Area's knowledge stands
  // alone, with no name over it.
  it("leaves out a place with nothing of its own, and shows the Area's with no name over it", () => {
    const sheet = open([{ ...WRECK, data: {} }, HARBOUR_AREA]);
    expect(within(sheet).getAllByRole('heading').map((h) => h.textContent)).toEqual(['How the harbour silted', 'The wreck’s cargo']);
  });

  // Purpose: a Location whose Area has nothing either says so in one line; never a blank sheet.
  it('says so in one line when neither has knowledge', () => {
    const sheet = open([{ ...WRECK, data: {} }, { ...HARBOUR_AREA, data: {} }]);
    expect(sheet.textContent).toContain('The book has no knowledge for this region.');
    expect(within(sheet).queryAllByRole('heading')).toEqual([]);
  });

  // Purpose (#2452): a Location whose Area has nothing shows its own knowledge alone, with no name over it.
  it('shows its own alone, with no name over it, when the Area has nothing', () => {
    const sheet = open([WRECK, { ...HARBOUR_AREA, data: {} }]);
    expect(within(sheet).getAllByRole('heading').map((h) => h.textContent)).toEqual(['Who strips her']);
  });
});

describe("the eyes on the Region sheet's Knowledge (rgs-2)", () => {
  // Purpose: each section's own heading carries its eye, on where the section is shown to the players; a tap on an eye
  // names that one section, by the place it belongs to, and no other.
  it("puts an eye on every section's heading, and a tap names that section alone", async () => {
    const user = userEvent.setup();
    const taps: [string, string, number | undefined][] = [];
    const sheet = open([WRECK, HARBOUR_AREA], {
      ...NO_EYES,
      section: (owner, section) => ({
        label: `Shown to the players: ${section.heading}`,
        shown: owner.entryId === HARBOUR_AREA.entryId && section.at === 0,
        gmOnly: false,
        glowClass: (className) => className,
        onTap: () => taps.push([section.heading, owner.entryId, section.at]),
      }),
    });
    const eyes = within(sheet).getAllByRole('switch');
    expect(eyes.map((e) => [e.getAttribute('aria-label'), e.getAttribute('aria-checked')])).toEqual([
      ['Shown to the players: Who strips her', 'false'],
      ['Shown to the players: How the harbour silted', 'true'],
      ['Shown to the players: The wreck’s cargo', 'false'],
    ]);
    expect(eyes.map((e) => e.closest('.headed-piece__head')?.querySelector('h4')?.textContent)).toEqual(['Who strips her', 'How the harbour silted', 'The wreck’s cargo']);
    await user.click(eyes[2]!);
    expect(taps).toEqual([['The wreck’s cargo', 'drowned-harbour', 1]]);
    await user.click(eyes[1]!);
    expect(taps.at(-1)).toEqual(['How the harbour silted', 'drowned-harbour', 0]);
    await user.click(eyes[0]!);
    expect(taps.at(-1)).toEqual(['Who strips her', 'the-wreck', 0]);
  });
});

describe("the Region sheet's Knowledge at a room on a floor in an Area (fxl-3; FX4)", () => {
  const MILL = { entryId: 'sunken-mill', name: 'The Sunken Mill', data: { type: 'area', facts: [{ lead: 'Water', text: 'Knee-deep on the lower floor.' }], gm: { sections: [{ heading: 'Who drowned the mill', text: 'The miller’s debt was called in at midwinter.' }, { heading: 'What walks the wheel room', text: 'It keeps to the wheel room while the wheel turns.' }] } } };
  const LOWER = { entryId: 'lower-floor', name: 'The Lower Floor', data: { type: 'floor', parentId: 'sunken-mill' } };
  const LOFT = { entryId: 'grain-loft', name: '7. The Grain Loft', data: { type: 'room', parentId: 'lower-floor', gm: { sections: [{ heading: 'Under the sacks', text: 'A trap to the wheel room.' }] } } };

  function Loft({ world, gmId, campaign, areaName = MILL.name }: { world: FakeWorld; gmId: string; campaign: string; areaName?: string }) {
    const chain = [LOFT, LOWER, { ...MILL, name: areaName }].map((e) => ({ ...e, packId: 'pack-mill' }));
    const eyes = useRegionEyes({
      db: world.db,
      user: { id: gmId, roles: { [campaign]: 'gm' } } as unknown as CurrentUser,
      campaignId: campaign,
      group: 1,
      chain,
      open: true,
      refused: () => null,
    });
    return <RegionSheet levels={levelsAt(chain)} eyes={eyes} onClose={() => undefined} />;
  }

  // Purpose: at a room two levels inside its Area the sheet shows the room's own part, then the Area's under the Area's
  // name, the floor with nothing left out; each section has its eye, and the Area's shared one, read from the database,
  // is the only one on.
  it("shows the room's own, then the Area's, the Area's shared section with its eye on", async () => {
    const world = createFakeDb();
    const gmId = world.addPerson('wren@mill.example', 'Wren');
    const campaign = world.addCampaign('The Wet Year', gmId);
    world.signInAs(gmId);
    world.tables.knowledge_shares.push({ id: 'share-1', campaign_id: campaign, group_number: 1, pack_id: 'pack-mill', entry_id: 'sunken-mill', section_at: 0, heading: 'Who drowned the mill', body: '', shared: true, shared_clock: 0, place_name: 'The Sunken Mill', undone: false, updated_at: '2026-12-05T10:00:00Z', created_at: '2026-12-05T10:00:00Z' } as never);
    render(
      <ToastHost>
        <Loft world={world} gmId={gmId} campaign={campaign} />
      </ToastHost>,
    );
    const sheet = screen.getByRole('dialog', { name: 'Region' });
    expect(within(sheet).getAllByRole('heading', { level: 3 }).map((h) => h.textContent)).toEqual(['7. The Grain Loft', 'The Sunken Mill']);
    expect((await within(sheet).findAllByRole('switch')).map((e) => [e.getAttribute('aria-label'), e.getAttribute('aria-checked')])).toEqual([
      ['Shown to the players: Under the sacks', 'false'],
      ['Shown to the players: Who drowned the mill', 'true'],
      ['Shown to the players: What walks the wheel room', 'false'],
    ]);
  });

  // Purpose (messy data): with a long Area name, the Area's heading carries the name whole, its shared section still on.
  it('keeps a long Area name whole', async () => {
    const world = createFakeDb();
    const gmId = world.addPerson('wren@mill.example', 'Wren');
    const campaign = world.addCampaign('The Wet Year', gmId);
    world.signInAs(gmId);
    world.tables.knowledge_shares.push({ id: 'share-1', campaign_id: campaign, group_number: 1, pack_id: 'pack-mill', entry_id: 'sunken-mill', section_at: 0, heading: 'Who drowned the mill', body: '', shared: true, shared_clock: 0, place_name: 'The Sunken Mill', undone: false, updated_at: '2026-12-05T10:00:00Z', created_at: '2026-12-05T10:00:00Z' } as never);
    const long = 'The Sunken Mill of the Lower Fen, below the Old Sluice Gate and the Miller’s Bridge';
    render(
      <ToastHost>
        <Loft world={world} gmId={gmId} campaign={campaign} areaName={long} />
      </ToastHost>,
    );
    const sheet = screen.getByRole('dialog', { name: 'Region' });
    expect(within(sheet).getAllByRole('heading', { level: 3 }).map((h) => h.textContent)).toEqual(['7. The Grain Loft', long]);
    expect((await within(sheet).findByRole('switch', { name: 'Shown to the players: Who drowned the mill' })).getAttribute('aria-checked')).toBe('true');
  });
});
