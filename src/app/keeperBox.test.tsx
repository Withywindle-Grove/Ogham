// @vitest-environment jsdom
// The keeper's box on a place's sheet (loop 5b piece H, TC4; spec docs/specs/town-rest.md "Piece H" and seam 1, "the
// sheet (G, H, I, J)"; page 19 TW2, TW3, approved ap-8; np-1, ap-15, ap-22; l5-3). Invented town and people only, on
// the stand-in database. In plain words:
//   * each person of the place in a box: "Name—Role" with the dash kept on the name's line, the description, the lines;
//   * two people the pack lists keeper first are drawn keeper first; no "Carries", no eye;
//   * the box makes the sheet two columns even with no picture; a place with no people draws no box;
//   * a failed read of the people says so, with Try again, and the sheet opens with its words.
import { cleanup, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { forgetPackPlaces } from '../modules/expedition/placePlay.ts';
import { createFakeDb, type FakeWorld } from '../testing/fakeDb.ts';
import { TownPlaceSheet, type SheetPlace } from './TownPlaceSheet.tsx';

vi.mock('./services.ts', async () => {
  const { createAppRegistry } = await import('./commandRegistry.ts');
  return { db: null, missingSettings: [], registry: createAppRegistry() };
});

let world: FakeWorld;
let campaign: string;

const CHAPEL = { id: 'chapel', key: '1', name: 'The Lantern Chapel', type: 'location', parentId: 'reedmouth', playerView: { text: 'A squat stone chapel with a brass lantern over its door.' } };
const HALL = { id: 'hall', key: '2', name: 'Wardens’ Hall', type: 'location', parentId: 'reedmouth', playerView: { text: 'On stilts above the flood line.' } };

function person(id: string, name: string, role: string, order: number, extra: Record<string, unknown> = {}) {
  const data = {
    id,
    name,
    role,
    locationId: 'chapel',
    order,
    playerView: { description: `${name}, as the book draws them.` },
    gm: { leads: [{ lead: 'Demeanour', text: 'Warm to the poor.' }, { lead: 'Speech', text: 'Slow and sure.' }, { lead: 'Desires', text: 'The lantern’s twin.' }] },
    holds: [{ itemId: 'brass-lantern', note: 'On her belt' }],
    ...extra,
  };
  world.tables.library_entries.push({ id: `entry-${id}`, pack_id: 'pack-reed', kind: 'npc', pack_entry_id: id, name, data });
}

function seed() {
  const owner = world.tables.campaigns.find((c) => c.id === campaign)!.gm_user_id;
  world.tables.packs.push({ id: 'pack-reed', owner_user_id: owner, campaign_id: null, name: 'The Reed Marches', kind: 'adventure', version: '1', format_version: 4, source: '', notes: '', extra_meta: {} });
  world.tables.campaign_packs.push({ id: 'cp-reed', campaign_id: campaign, pack_id: 'pack-reed', pack_name: 'The Reed Marches', option_choices: {}, priority: 1 });
  for (const p of [CHAPEL, HALL]) world.tables.library_entries.push({ id: `entry-${p.id}`, pack_id: 'pack-reed', kind: 'location', pack_entry_id: p.id, name: p.name, data: p });
  // Listed by the pack keeper first, though "Anse" sorts before "Sister Orla"; the database returns the verger first.
  person('anse', 'Anse', 'Verger', 1);
  person('orla', 'Sister Orla', 'Keeper of the Lantern Chapel', 0, { alignment: 'Lantern' });
}

function open(place: typeof CHAPEL) {
  const path: SheetPlace[] = [{ kind: 'town', place: { key: `place:${place.id}`, name: place.name, group: 'other', words: '', note: '', mapNumber: place.key } }];
  render(
    <TownPlaceSheet db={world.db} campaignId={campaign} townName="Reedmouth" packId="pack-reed" packPlaces={[]} path={path} open onOpenToday={() => {}} inn="" onInside={() => {}} onBack={() => {}} onClose={() => {}} />,
  );
  return screen.findByRole('dialog', { name: `Reedmouth: ${place.key}. ${place.name}` });
}

beforeEach(() => {
  world = createFakeDb();
  const gmId = world.addPerson('priya@lantern.example', 'Priya');
  campaign = world.addCampaign('The Ash Barrows', gmId);
  world.signInAs(gmId);
  forgetPackPlaces();
});
afterEach(cleanup);

describe('the keeper’s box (piece H, TC4)', () => {
  // Purpose (seam 1): two people the pack lists keeper first are drawn keeper first, each box "Name—Role" with the
  // dash joined to the name, the description, then the pack's lines with the alignment after Demeanour only.
  it('draws the place’s people in the pack’s order, the keeper first', async () => {
    seed();
    const sheet = within(await open(CHAPEL));
    const people = within(await sheet.findByRole('group', { name: 'People' }));
    const boxes = people.getAllByRole('heading', { level: 4 }).map((h) => h.textContent);
    expect(boxes).toEqual(['Sister Orla⁠—Keeper of the Lantern Chapel', 'Anse⁠—Verger']);
    const orla = within(people.getByRole('group', { name: 'Sister Orla—Keeper of the Lantern Chapel' }));
    expect(orla.getByText('Sister Orla, as the book draws them.')).toBeTruthy();
    const lines = [...orla.getAllByText(/:$/, { selector: 'strong' })].map((s) => s.parentElement?.textContent);
    expect(lines).toEqual(['Demeanour (Lantern): Warm to the poor.', 'Speech: Slow and sure.', 'Desires: The lantern’s twin.']);
    expect(people.getByRole('group', { name: 'Anse—Verger' }).textContent).toContain('Demeanour: Warm to the poor.');
    // The sheet takes two columns for the box, with no picture.
    expect(document.querySelector('.town-sheet--two')).toBeTruthy();
  });

  // Purpose (l5-3, TC6): no "Carries" line, though the person holds a thing; no eye and no link in the box.
  it('has no Carries line, no eye and no link', async () => {
    seed();
    const sheet = within(await open(CHAPEL));
    const people = await sheet.findByRole('group', { name: 'People' });
    expect(people.textContent).not.toContain('Carries');
    expect(within(people).queryAllByRole('button')).toHaveLength(0);
    expect(within(people).queryAllByRole('link')).toHaveLength(0);
  });

  // Purpose: a place with no people draws no box, and with no picture the sheet keeps one column.
  it('draws no box for a place with no people', async () => {
    seed();
    const sheet = within(await open(HALL));
    await sheet.findByText('On stilts above the flood line.');
    expect(sheet.queryByRole('group', { name: 'People' })).toBeNull();
    expect(document.querySelector('.town-sheet--two')).toBeNull();
  });

  // Purpose (seam 1): a failed read of the people says so with Try again; the sheet stays open with its words; Try
  // again reads them.
  it('says so when the people couldn’t be read, and the sheet opens', async () => {
    seed();
    const from = world.db.from.bind(world.db);
    let failing = true;
    const spy = vi.spyOn(world.db, 'from').mockImplementation(((table: string) => {
      const query = from(table as never);
      if (table !== 'library_entries' || !failing) return query;
      const select = query.select.bind(query);
      // The shared read of library entries (entryRead.ts) names the kind with `in`: only the people's read fails.
      const chain: Record<string, unknown> = {};
      Object.assign(chain, { in: () => chain, eq: () => chain, order: () => chain, range: () => Promise.resolve({ data: null, error: { message: 'Failed to fetch' } }) });
      return Object.assign(query, {
        select: (columns: string) => {
          const read = select(columns as never) as unknown as { in: (column: string, values: unknown[]) => unknown };
          const within = read.in.bind(read);
          read.in = (column, values) => (column === 'kind' && values.includes('npc') ? chain : within(column, values));
          return read;
        },
      });
    }) as unknown as typeof world.db.from);
    const sheet = within(await open(CHAPEL));
    await sheet.findByText('A squat stone chapel with a brass lantern over its door.');
    expect(await sheet.findByText("Couldn't read the people of 1. The Lantern Chapel. Check your connection and try again.")).toBeTruthy();
    failing = false;
    await userEvent.setup().click(sheet.getByRole('button', { name: 'Try again' }));
    expect(await sheet.findByRole('group', { name: 'People' })).toBeTruthy();
    expect(sheet.queryByText(/Couldn't read the people/)).toBeNull();
    spy.mockRestore();
  });
});
