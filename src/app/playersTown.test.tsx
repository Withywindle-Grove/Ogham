// @vitest-environment jsdom
// The players' town (loop 5b piece K1, TC14; ticket #278; spec docs/specs/town-rest.md "Piece K" and seam 1, "the
// players' town (K, C)"; page 54, approved 2026-11-29, l5b-5; trb-2; trk-1). The whole party's page on the stand-in
// database, as a player, with an invented town. In plain words:
//   * a player in Reedmouth gets the players' page, with "Places you know" in the town's card: the shown places by
//     number and players' name, in the number's order, no count; a hidden place is absent; a setting's shop the GM has
//     shown is a plain row, its name and its kind, with no chevron, and tapping it opens nothing (trb-2);
//   * with nothing shown in the list: "Your GM hasn't shown any places here yet.", no old town line, and "In town"
//     with Sell and Things to do (the signal names no place; spec l.349);
//   * twelve places show eight and "4 more places. Show all 12";
//   * a tap opens the wide sheet with the town's name over the heading and only the shown pieces, no person; a closed
//     place says "Closed today." on its row and in its sheet;
//   * a piece shown arrives and one hidden goes, without a reload; with all hidden, "Nothing of it is shown to you now.";
//   * a failed read says "Couldn't load the places you know." with Try again, keeping what was there; a failed sheet
//     says "Couldn't open what you know of this place." with Try again and stays open;
//   * nothing of the town is kept once the group leaves it;
//   * "In town" under the town's card is three tiles (K2, #279; l5b-4, 54-7), with no Ask for before a shop is shown,
//     and no "Where you stay" or stay line.
import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { runCommand, type CurrentUser } from '../core/commands.ts';
import { placeFromPack } from '../modules/expedition/placeFromPack.ts';
import { loadGroupPlaces, setPlace, showPiece } from '../modules/expedition/placePlay.ts';
import { hideTownPiece, showTownPiece } from '../modules/expedition/townParts.ts';
import { createFakeDb, type FakeWorld } from '../testing/fakeDb.ts';
import { ToastHost } from '../ui/ToastHost.tsx';
import { CampaignLog } from './campaignLog.tsx';
import { createAppRegistry } from './commandRegistry.ts';
import { PartyGroups } from './PartyGroups.tsx';
import { PlacesYouKnow } from './PlayersTown.tsx';

vi.mock('./services.ts', async () => {
  const { createAppRegistry: registryOf } = await import('./commandRegistry.ts');
  return { db: null, missingSettings: [], registry: registryOf() };
});
// A player's page of a town (#2248; playersTownPage.test.tsx) took the old parts' place in the app. They are drawn here
// without it until #2279 takes them away.
vi.mock('./PlayersTownPage.tsx', async (original) => ({ ...(await original<object>()), onTownsPage: () => false }));

const registry = createAppRegistry();
let world: FakeWorld;
beforeEach(() => {
  world = createFakeDb();
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

const TOWN = { id: 'reedmouth', name: 'Reedmouth', type: 'area', settlement: { size: 'small town' }, playerView: { text: 'Smoke over reed roofs.' } };
const CHAPEL = {
  id: 'chapel',
  key: '1',
  name: 'The Lantern Chapel of Saint Gloam',
  identity: 'A squat chapel by the quay.',
  playerView: { name: 'The Lantern Chapel', text: 'A squat stone chapel with a brass lantern over its door.', aspects: [{ lead: 'The lantern', text: 'Brass, green with age.' }] },
};
const HALL = { id: 'hall', key: '2', name: 'Wardens’ Hall', identity: 'On stilts above the flood line.', playerView: { text: 'On stilts above the flood line.' } };
const CELLAR = { id: 'cellar', key: '10', name: 'The Smugglers’ Cellar', identity: 'Under the fish market.' };

/** The GM, and Sam playing Wren, on an expedition in Reedmouth (a pack town marked Safe), the town shown or not. */
async function table({ townShown = true } = {}) {
  const gm = world.addPerson('priya@lantern.example', 'Priya');
  const sam = world.addPerson('sam@lantern.example', 'Sam');
  const campaign = world.addCampaign('The Ash Barrows', gm);
  const wren = world.addCharacter(campaign, 'Wren', { ownerId: sam });
  world.addMember(campaign, sam, 'player', wren);
  const users = { gm: { id: gm, roles: { [campaign]: 'gm' } } as CurrentUser, sam: { id: sam, roles: { [campaign]: 'player' } } as CurrentUser };
  world.tables.packs.push({ id: 'pack-reed', owner_user_id: gm, campaign_id: null, name: 'The Reed Marches', kind: 'adventure', version: '1', format_version: 4, source: '', notes: '', extra_meta: {} });
  world.tables.campaign_packs.push({ id: 'cp-reed', campaign_id: campaign, pack_id: 'pack-reed', pack_name: 'The Reed Marches', option_choices: {}, priority: 1 });
  world.tables.library_entries.push({ id: 'entry-town', pack_id: 'pack-reed', kind: 'location', pack_entry_id: TOWN.id, name: TOWN.name, data: TOWN });
  for (const p of [CHAPEL, HALL, CELLAR]) {
    world.tables.library_entries.push({ id: `entry-${p.id}`, pack_id: 'pack-reed', kind: 'location', pack_entry_id: p.id, name: p.name, data: { type: 'location', parentId: TOWN.id, ...p } });
  }
  world.signInAs(gm);
  const started = (await world.db.rpc('start_expedition' as never, { campaign, mode_id: 'dungeon' } as never)) as unknown as { data: { id: string } | null };
  const trip = started.data!.id;
  const moved = await runCommand(registry, world.db, users.gm, setPlace, { campaignId: campaign, group: 1, name: '', packEntry: { packId: 'pack-reed', packEntryId: TOWN.id, name: TOWN.name, data: TOWN } });
  if (!moved.ok) throw new Error(moved.message);
  const town = () => world.tables.places.find((p) => p.name === TOWN.name && !p.undone)!;
  Object.assign(town(), { safety: 'safe', town: {} });
  const visit = async () => (await loadGroupPlaces(world.db, campaign, trip))!.get(1)!;
  if (townShown) {
    const row = await visit();
    const shown = await runCommand(registry, world.db, users.gm, showPiece, { campaignId: campaign, row, piece: row.pieces.find((p) => p.kind === 'description')! });
    if (!shown.ok) throw new Error(shown.message);
  }
  /** The town's list as the GM's eyes leave it (set straight in the stand-in: the GM's own commands are tested elsewhere). */
  const list = (entries: Record<string, { name: string; kind?: string; shown?: boolean; open?: boolean }>) => {
    town().town = Object.fromEntries(Object.entries(entries).map(([key, e]) => [key, { kind: 'other', shown: true, open: true, ...e }]));
  };
  /** A pack place made (as piece I's first tap makes it), and the GM's eye on one of its pieces. */
  const made = new Map<string, string>();
  const eye = async (entry: typeof CHAPEL | typeof HALL, kind: 'description' | 'aspect', show = true) => {
    world.signInAs(gm);
    if (!made.has(entry.id)) {
      const lib = world.tables.library_entries.find((e) => e.pack_entry_id === entry.id)!;
      const result = await runCommand(registry, world.db, users.gm, placeFromPack, { campaignId: campaign, entry: { packId: 'pack-reed', packEntryId: entry.id, name: entry.name, data: lib.data as Record<string, unknown> } });
      if (!result.ok) throw new Error(result.message);
      made.set(entry.id, result.value.id);
    }
    const piece = world.tables.place_pieces.find((pc) => pc.place_id === made.get(entry.id) && !pc.undone && (kind === 'description' ? pc.kind === 'description' : pc.kind !== 'description' && pc.kind !== 'person'))!;
    const done = await runCommand(registry, world.db, users.gm, show ? showTownPiece : hideTownPiece, { campaignId: campaign, visitId: (await visit()).id, pieceId: String(piece.id) });
    if (!done.ok) throw new Error(done.message);
    world.signInAs(sam);
  };
  /** A person in the chapel, shown on the visit: never sent to a player (l5-3). */
  const person = async () => {
    const id = 'piece-keeper';
    world.tables.place_pieces.push({ id, campaign_id: campaign, place_id: made.get('chapel'), kind: 'person', body: 'Old Marrow keeps the lantern.', lead: 'Old Marrow', undone: false });
    world.tables.town_piece_shows.push({ id: 'show-keeper', campaign_id: campaign, group_place_id: (await visit()).id, piece_id: id, group_number: 1, shown: true, shown_at: new Date().toISOString(), undone: false });
    return id;
  };
  return { gm, sam, wren, campaign, users, list, eye, person, visit, town, trip };
}

function open(t: Awaited<ReturnType<typeof table>>) {
  world.signInAs(t.sam);
  const campaign = { id: t.campaign, name: 'The Ash Barrows', role: 'player' as const, line: null };
  return render(
    <ToastHost>
      <CampaignLog db={world.db} user={t.users.sam} campaignId={t.campaign}>
        <PartyGroups db={world.db} user={t.users.sam} campaign={campaign} actor={{ id: t.wren, name: 'Wren', skills: new Set(), items: new Set() }} />
      </CampaignLog>
    </ToastHost>,
  );
}

const known = () => screen.findByRole('group', { name: 'Places you know' });
const sheetOf = (name: string) => screen.findByRole('dialog', { name: `Reedmouth: ${name}` });

describe("the players' town: Places you know (K1)", () => {
  // Purpose (54-1; l5b-3, tn-2, pn-1, finding 2, trb-2): a player in Reedmouth gets the players' page, and "Places you
  // know" in the town's card lists the shown places by number and players' name, in the number's order (10 after 2),
  // with their first shown line and no count; a hidden place is absent; a setting's shop is a plain row, its name and
  // its kind, no chevron, and a tap on it opens nothing.
  it("lists the shown places by number and players' name; a hidden one is absent; a setting's shop is a plain row", async () => {
    const t = await table();
    t.list({
      'place:cellar': { name: 'The Smugglers’ Cellar' },
      'place:chapel': { name: 'The Lantern Chapel' },
      'place:hall': { name: 'Wardens’ Hall', shown: false },
      'service:chandler': { name: 'The Chandler', kind: 'shop' },
    });
    await t.eye(CHAPEL, 'description');
    const { container } = open(t);
    const list = await known();
    expect(container.querySelector('.players-page')).toBeTruthy();
    // In the town's own card, at the left.
    expect(list.closest('[aria-label^="Where you are"]')).toBeTruthy();
    await within(list).findByText('A squat stone chapel with a brass lantern over its door.');
    const titles = [...list.querySelectorAll('.list-row__title')].map((n) => n.textContent);
    expect(titles).toEqual(['1. The Lantern Chapel', '10. The Smugglers’ Cellar', 'The Chandler']);
    expect(within(list).getByRole('heading', { name: 'Places you know' }).textContent).toBe('Places you know');
    expect(container.textContent).not.toContain('Wardens’ Hall');
    expect(container.textContent).not.toContain('Saint Gloam');
    // The setting's shop: its kind, no button to open it.
    expect(within(list).getByText('Shop')).toBeTruthy();
    expect(within(list).queryByRole('button', { name: /The Chandler/ })).toBeNull();
    expect(within(list).getByRole('button', { name: 'Open 1. The Lantern Chapel' })).toBeTruthy();
  });

  // Purpose (54-5 A; trk-1; spec l.349): in a town with nothing in its list shown, the heading stands with "Your GM
  // hasn't shown any places here yet."; "In town" still stands, from scene_town_here, with Sell and Things to do but
  // no Ask for (no shop shown) and no Where you stay; no old town line.
  it('says the GM has shown no places yet, and "In town" has Sell and Things to do', async () => {
    const t = await table();
    t.list({ 'place:hall': { name: 'Wardens’ Hall', shown: false } });
    const { container } = open(t);
    const list = await known();
    expect(await within(list).findByText('Your GM hasn’t shown any places here yet.')).toBeTruthy();
    expect(screen.queryByRole('heading', { name: 'Places in town' })).toBeNull();
    const buttons = await screen.findByRole('region', { name: 'In Reedmouth: Wren' });
    expect(within(buttons).getAllByRole('button').map((b) => b.querySelector('.town-tile__words > :first-child')?.textContent)).toEqual(['Sell', 'Things to do']);
    for (const name of [/Ask for/, /Where you stay/]) expect(screen.queryByRole('button', { name })).toBeNull();
    expect(container.textContent).not.toContain('Wardens’ Hall');
  });

  // Purpose (K2, l5b-4; 54-1, 54-7): once a shop is shown, "In town" stands under the town's card on the players' page
  // as three tiles, Ask for first, with no "Where you stay" and no stay line; with nothing listed to do, "Things to
  // do" has no line.
  it('draws "In town" under the card as three tiles once a shop is shown, with no Where you stay', async () => {
    const t = await table();
    t.list({ 'place:chapel': { name: 'The Lantern Chapel', kind: 'shop' } });
    const { container } = open(t);
    const buttons = await screen.findByRole('region', { name: /^In Reedmouth/ });
    expect(screen.getByRole('heading', { name: 'In town' })).toBeTruthy();
    expect(within(buttons).getAllByRole('button').map((b) => b.querySelector('.town-tile__words > :first-child')?.textContent)).toEqual(['Ask for', 'Sell', 'Things to do']);
    expect(within(buttons).getByRole('button', { name: 'Ask for' }).textContent).toBe('Ask forBuy something');
    expect(within(buttons).getByRole('button', { name: 'Things to do' }).textContent).toBe('Things to do');
    expect(screen.queryByRole('button', { name: /Where you stay/ })).toBeNull();
    expect(container.textContent).not.toMatch(/stays at|nowhere to stay/);
    expect(container.querySelector('.players-page')).toBeTruthy();
    expect(screen.queryByRole('heading', { name: 'Places in town' })).toBeNull();
  });

  // Purpose (54-7 C): with a place shown that is not a shop, no "Ask for" tile: Sell and Things to do alone.
  it('has no Ask for tile with no shop shown', async () => {
    const t = await table();
    t.list({ 'place:chapel': { name: 'The Lantern Chapel', kind: 'other' } });
    open(t);
    const buttons = await screen.findByRole('region', { name: /^In Reedmouth/ });
    expect(within(buttons).queryByRole('button', { name: 'Ask for' })).toBeNull();
    expect(within(buttons).getAllByRole('button')).toHaveLength(2);
  });

  // Purpose (54-5 C, story 89): while the list is read, still bars stand under the heading.
  it('shows still bars while the list loads', async () => {
    const t = await table();
    t.list({ 'place:chapel': { name: 'The Lantern Chapel' } });
    const real = world.db.rpc.bind(world.db);
    let release = () => {};
    const held = new Promise<void>((done) => (release = done));
    // The town's own read on a player's Scene since perf P3c: its pictures (the pieces come in the store's one read).
    vi.spyOn(world.db, 'rpc').mockImplementation(((name: string, args: Record<string, unknown>) =>
      name === 'scene_town_pictures' ? held.then(() => real(name as never, args as never)) : real(name as never, args as never)) as never);
    open(t);
    const list = await known();
    expect(within(list).getByRole('status', { name: 'Loading the places you know' })).toBeTruthy();
    release();
    expect(await within(list).findByText('1. The Lantern Chapel')).toBeTruthy();
  });

  // Purpose (trk-1, hard rule 5): before the town itself is shown, there is no "Places you know" at all.
  it('shows nothing of the list before the town is shown', async () => {
    const t = await table({ townShown: false });
    t.list({ 'place:chapel': { name: 'The Lantern Chapel' } });
    open(t);
    await screen.findByRole('heading', { name: TOWN.name });
    expect(screen.queryByRole('group', { name: 'Places you know' })).toBeNull();
  });

  // Purpose (54-5 D): twelve places show eight rows and "4 more places. Show all 12"; the link shows all twelve.
  it('shows eight of twelve, then all on Show all 12', async () => {
    const t = await table();
    t.list(Object.fromEntries(Array.from({ length: 12 }, (_, i) => [`service:stall-${i + 1}`, { name: `Stall ${String(i + 1).padStart(2, '0')}`, kind: 'shop' }])));
    open(t);
    const list = await known();
    await within(list).findByText('Stall 01');
    expect(list.querySelectorAll('.list-row__title')).toHaveLength(8);
    expect(within(list).getByText(/4 more places\./)).toBeTruthy();
    await userEvent.click(within(list).getByRole('button', { name: 'Show all 12' }));
    expect(list.querySelectorAll('.list-row__title')).toHaveLength(12);
  });

  // Purpose (54-5 E): a failed read says "Couldn't load the places you know." with Try again; Try again reads again.
  it('says a failed read with Try again, and reads again', async () => {
    const t = await table();
    t.list({ 'place:chapel': { name: 'The Lantern Chapel' } });
    const real = world.db.rpc.bind(world.db);
    // The town's own read on a player's Scene since perf P3c: its pictures (the pieces come in the store's one read).
    const spy = vi.spyOn(world.db, 'rpc').mockImplementation(((name: string, args: Record<string, unknown>) =>
      name === 'scene_town_pictures' ? Promise.resolve({ data: null, error: { message: 'Failed to fetch' } }) : real(name as never, args as never)) as never);
    open(t);
    const list = await known();
    expect(await within(list).findByText('Couldn’t load the places you know.')).toBeTruthy();
    expect(within(list).queryByText('Your GM hasn’t shown any places here yet.')).toBeNull();
    spy.mockRestore();
    await userEvent.click(within(list).getByRole('button', { name: 'Try again' }));
    expect(await within(list).findByText('1. The Lantern Chapel')).toBeTruthy();
    expect(within(list).queryByText('Couldn’t load the places you know.')).toBeNull();
  });
});

describe("the players' town: a place's sheet (K1)", () => {
  // Purpose (54-3, 54-3b; l5-3, l.356): a tap opens the wide sheet, the town's name over the heading, with only the
  // shown pieces (the lantern, not shown, is absent) and no person, at the reading width with no picture; ✕ closes it
  // and focus goes back to the row.
  it('opens with only the shown pieces, no person, and closes back to the row', async () => {
    const t = await table();
    t.list({ 'place:chapel': { name: 'The Lantern Chapel' } });
    await t.eye(CHAPEL, 'description');
    await t.person();
    open(t);
    const row = await within(await known()).findByRole('button', { name: 'Open 1. The Lantern Chapel' });
    await userEvent.click(row);
    const sheet = await sheetOf('1. The Lantern Chapel');
    expect(await within(sheet).findByText('A squat stone chapel with a brass lantern over its door.')).toBeTruthy();
    expect(within(sheet).queryByText(/Brass, green with age/)).toBeNull();
    expect(sheet.textContent).not.toContain('Old Marrow');
    expect(within(sheet).queryByRole('switch')).toBeNull();
    // With no picture, one column held to the reading width (l.356, 54-3b).
    expect(sheet.querySelector('.town-sheet')?.className).toBe('town-sheet town-sheet--reading');
    await userEvent.click(within(sheet).getByRole('button', { name: 'Close' }));
    await waitFor(() => expect(document.activeElement).toBe(row));
  });

  // Purpose (FX3-3, #813; fx3-7): the players' place in town opens as the centred card on a tablet and the PC, never
  // the Side panel beside the rail; it is the Wide card (720 px, the GM's sheet's width), and the Sheet, so on a phone it
  // rises from the foot.
  it('opens as the centred card, the sheet from the foot on a phone', async () => {
    const t = await table();
    t.list({ 'place:chapel': { name: 'The Lantern Chapel' } });
    await t.eye(CHAPEL, 'description');
    open(t);
    await userEvent.click(await within(await known()).findByRole('button', { name: 'Open 1. The Lantern Chapel' }));
    const card = await sheetOf('1. The Lantern Chapel');
    expect(card.className).toContain('dialog--wide');
    expect(card.className).toContain('dialog--sheet');
    expect(card.className).not.toContain('dialog--side');
  });

  // Purpose (54-5 D, 54-3c; finding 1): a closed place says "Closed today." on its row and under its sheet's heading.
  it('says Closed today on a closed place’s row and in its sheet', async () => {
    const t = await table();
    t.list({ 'place:chapel': { name: 'The Lantern Chapel', open: false } });
    await t.eye(CHAPEL, 'description');
    open(t);
    const list = await known();
    expect(await within(list).findByText('Closed today.', { exact: false })).toBeTruthy();
    await userEvent.click(within(list).getByRole('button', { name: 'Open 1. The Lantern Chapel' }));
    expect(within(await sheetOf('1. The Lantern Chapel')).getByText('Closed today.')).toBeTruthy();
  });

  // Purpose (54-6 B; stories 96, 97): with the sheet open, a piece the GM shows arrives without a reload, and once
  // everything is hidden again the sheet says "Nothing of it is shown to you now."
  it('takes a piece shown and one hidden without a reload', async () => {
    const t = await table();
    t.list({ 'place:chapel': { name: 'The Lantern Chapel' } });
    await t.eye(CHAPEL, 'description');
    open(t);
    await userEvent.click(await within(await known()).findByRole('button', { name: 'Open 1. The Lantern Chapel' }));
    const sheet = await sheetOf('1. The Lantern Chapel');
    await within(sheet).findByText('A squat stone chapel with a brass lantern over its door.');
    await t.eye(CHAPEL, 'aspect');
    expect(await within(sheet).findByText('Brass, green with age.', {}, { timeout: 3000 })).toBeTruthy();
    await t.eye(CHAPEL, 'aspect', false);
    await t.eye(CHAPEL, 'description', false);
    expect(await within(sheet).findByText('Nothing of it is shown to you now.', {}, { timeout: 3000 })).toBeTruthy();
  });

  // Purpose (54-6 A): a place with only its picture shown opens on the picture, with no "nothing shown" line.
  it('opens a picture-only place on its picture alone', async () => {
    const t = await table();
    t.list({ 'place:chapel': { name: 'The Lantern Chapel' } });
    await t.eye(CHAPEL, 'description');
    world.tables.place_pieces.push({ id: 'piece-chapel-picture', campaign_id: t.campaign, place_id: world.tables.place_pieces.find((p) => p.kind === 'description' && p.body === CHAPEL.playerView.text)!.place_id, kind: 'picture', body: '', lead: '', asset_id: 'asset-chapel', undone: false });
    world.tables.town_piece_shows.push({ id: 'show-chapel-picture', campaign_id: t.campaign, group_place_id: (await t.visit()).id, piece_id: 'piece-chapel-picture', group_number: 1, shown: true, shown_at: new Date(Date.now() + 1000).toISOString(), undone: false });
    await t.eye(CHAPEL, 'description', false);
    open(t);
    await userEvent.click(await within(await known()).findByRole('button', { name: 'Open 1. The Lantern Chapel' }));
    const sheet = await sheetOf('1. The Lantern Chapel');
    await waitFor(() => expect(sheet.querySelector('.town-sheet__left')).toBeTruthy());
    // With a picture, two columns and no reading-width hold.
    expect(sheet.querySelector('.town-sheet')?.className).toBe('town-sheet town-sheet--two');
    expect(within(sheet).queryByText('Nothing of it is shown to you now.')).toBeNull();
    expect(within(sheet).queryByText('Opening…')).toBeNull();
  });

  // Purpose (54-6 D): a failed read of the sheet says "Couldn't open what you know of this place." with Try again,
  // and the sheet stays open; Try again reads it.
  it('says a failed sheet read with Try again, and stays open', async () => {
    const t = await table();
    t.list({ 'place:chapel': { name: 'The Lantern Chapel' } });
    await t.eye(CHAPEL, 'description');
    open(t);
    const row = await within(await known()).findByRole('button', { name: 'Open 1. The Lantern Chapel' });
    await within(await known()).findByText('A squat stone chapel with a brass lantern over its door.');
    const real = world.db.rpc.bind(world.db);
    // The sheet's own read on a player's Scene since perf P3c: the pictures (the pieces come in the store's one read).
    const spy = vi.spyOn(world.db, 'rpc').mockImplementation(((name: string, args: Record<string, unknown>) =>
      name === 'scene_town_pictures' ? Promise.resolve({ data: null, error: { message: 'Failed to fetch' } }) : real(name as never, args as never)) as never);
    await userEvent.click(row);
    const sheet = await sheetOf('1. The Lantern Chapel');
    expect(await within(sheet).findByText('Couldn’t open what you know of this place.')).toBeTruthy();
    spy.mockRestore();
    await userEvent.click(within(sheet).getByRole('button', { name: 'Try again' }));
    expect(await within(sheet).findByText('A squat stone chapel with a brass lantern over its door.')).toBeTruthy();
  });

  // Purpose (review bug 4; l.358): with a place's sheet open, the group leaves the town and the sheet's next read fails:
  // the sheet says so with Try again, never keeps the old place's words (here "Places you know" is drawn alone, so the
  // page does not take it away first).
  it('a failed sheet read after the group leaves keeps nothing of the place', async () => {
    const t = await table();
    t.list({ 'place:chapel': { name: 'The Lantern Chapel' } });
    await t.eye(CHAPEL, 'description');
    world.signInAs(t.sam);
    render(
      <ToastHost>
        <CampaignLog db={world.db} user={t.users.sam} campaignId={t.campaign}>
          <PlacesYouKnow db={world.db} campaignId={t.campaign} group={1} townName="Reedmouth" rules={null} />
        </CampaignLog>
      </ToastHost>,
    );
    await userEvent.click(await within(await known()).findByRole('button', { name: 'Open 1. The Lantern Chapel' }));
    const sheet = await sheetOf('1. The Lantern Chapel');
    await within(sheet).findByText('A squat stone chapel with a brass lantern over its door.');
    const real = world.db.rpc.bind(world.db);
    vi.spyOn(world.db, 'rpc').mockImplementation(((name: string, args: Record<string, unknown>) =>
      name === 'scene_town_pieces' ? Promise.resolve({ data: null, error: { message: 'Failed to fetch' } }) : real(name as never, args as never)) as never);
    world.signInAs(t.gm);
    const moved = await runCommand(registry, world.db, t.users.gm, setPlace, { campaignId: t.campaign, group: 1, name: 'The Reed Causeway', placeId: null, packEntry: null });
    if (!moved.ok) throw new Error(moved.message);
    world.signInAs(t.sam);
    expect(await within(sheet).findByText('Couldn’t open what you know of this place.', {}, { timeout: 3000 })).toBeTruthy();
    expect(sheet.textContent).not.toContain('A squat stone chapel');
  });

  // Purpose (story 96; "nothing kept once the group leaves"): once the group moves on from the town, "Places you know"
  // and every place's words leave the page.
  it('keeps nothing once the group leaves the town', async () => {
    const t = await table();
    t.list({ 'place:chapel': { name: 'The Lantern Chapel' } });
    await t.eye(CHAPEL, 'description');
    const { container } = open(t);
    await within(await known()).findByText('1. The Lantern Chapel');
    world.signInAs(t.gm);
    const moved = await runCommand(registry, world.db, t.users.gm, setPlace, { campaignId: t.campaign, group: 1, name: 'The Reed Causeway', placeId: null, packEntry: null });
    if (!moved.ok) throw new Error(moved.message);
    world.signInAs(t.sam);
    await waitFor(() => expect(screen.queryByRole('group', { name: 'Places you know' })).toBeNull(), { timeout: 3000 });
    expect(container.textContent).not.toContain('Lantern Chapel');
  });
});
