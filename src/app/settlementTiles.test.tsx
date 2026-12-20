// @vitest-environment jsdom
// The Settlement tab's tiles (STL6, #1144; docs/specs/town-settlement.md SM3 second half, SM5, Testing seam 3; ts-29,
// ts-31, ts-33; page 87, frames 87-A1, 87-B1 and 87-P1, approved 2026-12-11). The tab on the stand-in database, with an
// invented town. Invented names only (hard rule 2). What it checks, in plain words:
//   1. A player's Places lists the places shown to their group, each with its map number, "N known" at its head; a
//      closed place sits in the folded "Closed now" group, its row muted and named closed, still a tap that says why.
//   2. The characters at a place show as letters, and the player's own place carries the pin.
//   3. The GM's Places lists every place in town, a hidden one marked "Hidden from players", Hide all at its head, the
//      closed place folded at the foot; no Things to do and no Safety and encounters on the tile.
//   4. The map tile holds About and Settlement rules, each a tap that says why until the book is built.
//   5. A player's tab draws Purse and Rumours as named tiles; no tile says "Company" or "block".
import { act, cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { CurrentUser } from '../core/commands.ts';
import { clearCampaignStores } from '../core/campaignStore.ts';
import type { Whereabouts } from '../modules/expedition/play.ts';
import { createFakeDb, type FakeWorld } from '../testing/fakeDb.ts';
import { ToastHost } from '../ui/ToastHost.tsx';
import { CampaignLog } from './campaignLog.tsx';
import { forgetCampaignSetting } from './campaignSetting.ts';
import { SettlementTab } from './SettlementTab.tsx';

vi.mock('./services.ts', async () => {
  const { createAppRegistry } = await import('./commandRegistry.ts');
  return { db: null, missingSettings: [], registry: createAppRegistry() };
});

let world: FakeWorld;
beforeEach(() => {
  world = createFakeDb();
  forgetCampaignSetting();
});
afterEach(() => {
  cleanup();
  clearCampaignStores(world.db, null);
  vi.restoreAllMocks();
});

const PLACES = [
  { id: 'ms-market', key: '1', name: 'The Reed Market', line: 'Market' },
  { id: 'ms-inn', key: '2', name: 'Eel and Lantern', line: 'Inn' },
  { id: 'ms-chapel', key: '4', name: 'Chapel of the Tide', line: 'Temple' },
  { id: 'ms-smithy', key: '5', name: 'Hobb’s Smithy', line: 'Smith' },
];

/** Mossford, a town of four places (the chapel hidden, the smithy closed); Wenna (Sam's) and Odo (Jo's) at the inn. */
function stay() {
  const gm = world.addPerson('priya@lantern.example', 'Priya');
  const sam = world.addPerson('sam@lantern.example', 'Sam');
  const jo = world.addPerson('jo@lantern.example', 'Jo');
  const campaign = world.addCampaign('The Mossford Stay', gm);
  const wenna = world.addCharacter(campaign, 'Wenna', { ownerId: sam });
  const odo = world.addCharacter(campaign, 'Odo', { ownerId: jo });
  world.addMember(campaign, sam, 'player', wenna);
  world.addMember(campaign, jo, 'player', odo);
  world.tables.packs.push({ id: 'pack-moss', owner_user_id: gm, campaign_id: null, name: 'The Mossford Stay', version: '1', kind: 'adventure', format_version: 4, source: '', notes: '', extra_meta: {} });
  world.tables.campaign_packs.push({ id: 'link-moss', campaign_id: campaign, pack_id: 'pack-moss', pack_name: 'The Mossford Stay', option_choices: {}, priority: 1 });
  world.tables.library_entries.push({ id: 'entry-ms-town', pack_id: 'pack-moss', kind: 'location', pack_entry_id: 'ms-town', name: 'Mossford', data: { id: 'ms-town', name: 'Mossford', type: 'area', parentId: null, settlement: { size: 'Small town' } } });
  for (const p of PLACES) {
    world.tables.library_entries.push({ id: `entry-${p.id}`, pack_id: 'pack-moss', kind: 'location', pack_entry_id: p.id, name: p.name, data: { id: p.id, name: p.name, type: 'location', parentId: 'ms-town', key: p.key, identity: p.line } });
  }
  const town = Object.fromEntries(PLACES.map((p) => [`place:${p.id}`, { name: p.name, kind: 'other', shown: p.id !== 'ms-chapel', open: p.id !== 'ms-smithy' }]));
  world.tables.places.push({ id: 'place-mossford', campaign_id: campaign, name: 'Mossford', players_name: 'Mossford', settlement: { size: 'Small town' }, safety: 'safe', town, pack_id: 'pack-moss', pack_entry_id: 'ms-town', pack_type: 'area', undone: false, version: 1 });
  world.tables.expeditions.push({ id: 'trip-moss', campaign_id: campaign, session_id: null, mode: 'dungeon', started_at: 0, ended_at: 3600, who_went: [wenna, odo], summary: null, started_by: gm, undone: false, version: 1, created_at: '2026-12-12T09:00:00Z' });
  world.tables.group_places.push({ id: 'visit-moss', campaign_id: campaign, expedition_id: 'trip-moss', group_number: 1, place_id: 'place-mossford', shown: true, moved_on: false, undone: false, created_at: '2026-12-12T09:30:00Z' });
  world.tables.place_pieces.push({ id: 'piece-moss', campaign_id: campaign, place_id: 'place-mossford', kind: 'description', body: 'Reed roofs over a tidal market.', lead: '', position: 0, undone: false });
  world.tables.piece_shows.push({ id: 'show-moss', campaign_id: campaign, group_place_id: 'visit-moss', piece_id: 'piece-moss', group_number: 1, shown: true, shown_at: '2026-12-12T09:31:00Z', undone: false });
  const whereabouts: Whereabouts[] = [
    { actorId: wenna, placeId: 'place-mossford', placeName: 'Mossford', spot: 'place:ms-inn', arrivedSeconds: 0 },
    { actorId: odo, placeId: 'place-mossford', placeName: 'Mossford', spot: 'place:ms-inn', arrivedSeconds: 0 },
  ];
  const users = { gm: { id: gm, roles: { [campaign]: 'gm' } } as CurrentUser, sam: { id: sam, roles: { [campaign]: 'player' } } as CurrentUser };
  return { gm, sam, campaign, wenna, whereabouts, users };
}

function open(t: ReturnType<typeof stay>, as: 'gm' | 'sam') {
  world.signInAs(as === 'gm' ? t.gm : t.sam);
  const user = t.users[as];
  const campaign = { id: t.campaign, name: 'The Mossford Stay', role: as === 'gm' ? ('gm' as const) : ('player' as const), line: null };
  return render(
    <ToastHost>
      <CampaignLog db={world.db} user={user} campaignId={t.campaign}>
        <SettlementTab
          db={world.db}
          user={user}
          campaign={campaign}
          gm={as === 'gm'}
          settlement={{ placeId: 'place-mossford', name: 'Mossford' }}
          whereabouts={t.whereabouts}
          ownActorId={as === 'gm' ? null : t.wenna}
        />
      </CampaignLog>
    </ToastHost>,
  );
}

const wait = () => act(async () => new Promise((done) => setTimeout(done, 200)));
const placesTile = () => screen.findByRole('group', { name: 'Places' });

describe("the player's Places tile (87-A1)", () => {
  it('lists the places shown, numbered, with closed ones folded at the foot and a tap that says why', async () => {
    // Purpose: a player reads the shown places with their map numbers and "N known"; the closed smithy sits in
    // "Closed now: 1", its row muted and named closed, still a tap whose pop-up says why (ts-29; hard rule 10).
    const t = stay();
    open(t, 'sam');
    const tile = await placesTile();
    await waitFor(() => expect(within(tile).getByText('3 known')).toBeTruthy());
    expect(within(tile).getByText('The Reed Market')).toBeTruthy();
    // The hidden chapel never reaches the player (hard rule 5).
    expect(within(tile).queryByText('Chapel of the Tide')).toBeNull();
    const fold = within(tile).getByText('Closed now: 1');
    expect(fold.closest('details')?.open).toBe(false);
    await userEvent.setup().click(fold);
    const closed = within(tile).getByRole('button', { name: /Hobb’s Smithy, closed/ });
    expect(closed.closest('.list-row--unavailable')).not.toBeNull();
    await userEvent.setup().click(closed);
    expect(await screen.findByText('Hobb’s Smithy is closed')).toBeTruthy();
  });

  it("shows who is at a place, and pins the player's own", async () => {
    // Purpose: the inn carries Wenna's and Odo's letters, and the pin of Wenna's player, said in words (ts-31).
    const t = stay();
    open(t, 'sam');
    const tile = await placesTile();
    const inn = await within(tile).findByRole('button', { name: /Eel and Lantern, where you are, Wenna and Odo here/ });
    expect(within(inn).getByText('W')).toBeTruthy();
    expect(within(inn).getByText('O')).toBeTruthy();
    expect(inn.querySelector('.settlement-places__pin')).not.toBeNull();
    expect(inn.querySelector('.circle-mark--own')?.textContent).toBe('W');
  });

  it('draws Purse and Rumours named, the map tile with About and Settlement rules, and no banned words', async () => {
    // Purpose: the tiles 87-A1 names are there (Purse and Rumours empty, ⚑3 of #1143); About and Settlement rules are
    // taps that say why until STL23 builds them; nothing says "Company" or "block".
    const t = stay();
    open(t, 'sam');
    await placesTile();
    await wait();
    for (const name of ['Purse', 'Rumours', 'Your lodging', 'Waiting on the GM', 'Map of Mossford']) expect(screen.getByText(name)).toBeTruthy();
    await userEvent.setup().click(screen.getByRole('button', { name: 'Settlement rules' }));
    expect(await screen.findByText(/Not built yet/)).toBeTruthy();
    const words = document.body.textContent ?? '';
    expect(words).not.toMatch(/Company/);
    expect(words).not.toMatch(/\bblock\b/i);
  });
});

describe("the GM's Places tile (87-B1)", () => {
  it('lists every place, the hidden one marked, Hide all at its head, the closed one folded', async () => {
    // Purpose: the GM sees all four places, "Hidden from players" on the chapel, Hide all, the smithy in "Closed now: 1",
    // and none of the place page's other parts (Things to do, Safety and encounters).
    const t = stay();
    open(t, 'gm');
    const tile = await placesTile();
    await waitFor(() => expect(within(tile).getByText('Chapel of the Tide')).toBeTruthy());
    expect(within(tile).getByText(/Hidden from players/)).toBeTruthy();
    expect(within(tile).getByRole('button', { name: 'Hide all places in town' })).toBeTruthy();
    expect(within(tile).getByText('Closed now: 1')).toBeTruthy();
    expect(within(tile).getByRole('button', { name: /Open 2\. Eel and Lantern, Wenna and Odo here/ })).toBeTruthy();
    expect(screen.queryByText('Things to do')).toBeNull();
    expect(screen.queryByText('Safety and encounters')).toBeNull();
    // The GM's tab has no Purse or Rumours tile (87-B1), and no Waiting for you (D11: it is in Notices).
    expect(screen.queryByText('Purse')).toBeNull();
    expect(screen.queryByText('Waiting for you')).toBeNull();
  });
});
