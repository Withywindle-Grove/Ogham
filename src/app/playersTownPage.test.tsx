// @vitest-environment jsdom
// A player's page of a town (#2248; docs/specs/town.md, TWN3 and "What each player may read"; mockups M56, M57, M110, M112,
// M115, M117 and M120, approved 2026-12-27), in the whole app on the stand-in database. Invented places, people and words
// only (hard rule 2). In plain words:
//   * a place with nothing open shows its name, and nothing tells that there is more: no count, no gap, no mark (L1);
//   * the words the GM opened stand whole; a person's name in them is plain words, with no link and no tap;
//   * Shops and Services say "You know of no shops here.", in the same words where the GM hides one as where there is none (L5);
//   * the boxes and rules open to the player are full tiles of one look: a creature behind a person's name looks as any other;
//   * one tile alone stands open; two or more start minimized, and the device keeps what was opened, for each person;
//   * none of the Scene's Caller, Light, Rules, Move on or Next turn;
//   * the map: the town's shared one; else Places where a place is known; else a grey Map that says so;
//   * a character moved to an inn has that inn's page, and the other player keeps the town's;
//   * one who stays while the party is away keeps the town and its map, without the party's map; one on an expedition into it has the page;
//   * an eye shut again takes its words off; offline the page stays, with a mark;
//   * the GM's view as the player shows the same page.
import { act, cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { runCommand, type CurrentUser } from '../core/commands.ts';
import { forgetFileLinks } from '../core/files.ts';
import { hideBookRow, showBookRow } from '../modules/expedition/bookRowShows.ts';
import { placeFromPack } from '../modules/expedition/placeFromPack.ts';
import { forgetPackPlaces, setPlace, toPlace } from '../modules/expedition/placePlay.ts';
import { showTownPlace } from '../modules/expedition/townPlaces.ts';
import { loadTownSpots } from '../modules/expedition/townSpots.ts';
import { moveInTown } from '../modules/expedition/townWhere.ts';
import { createFakeDb, type FakeWorld } from '../testing/fakeDb.ts';
import { goOnline } from '../testing/goOnline.ts';
import { openTab } from '../testing/playerTabs.ts';
import { showInTown } from '../testing/showInTown.ts';
import { Root } from './App.tsx';
import { forgetCampaignSetting } from './campaignSetting.ts';
import { createAppRegistry } from './commandRegistry.ts';
import { PartyGroups } from './PartyGroups.tsx';
import { PlayersTownPage, PlayersTownUnread, townKnownFrom, townRound } from './PlayersTownPage.tsx';
import { ToastHost } from '../ui/ToastHost.tsx';

vi.mock('./services.ts', async () => {
  const { createAppRegistry } = await import('./commandRegistry.ts');
  return { db: null, missingSettings: [], registry: createAppRegistry() };
});

const registry = createAppRegistry();
const SECRETS = ['The ferry sinks at dawn.', 'She drowned them all.', 'The Polers', 'They own the ferry.', 'Sedge the Drowner', 'net-loft', 'The Net Loft'];
const TOWN = {
  id: 'reedmouth',
  name: 'Reedmouth',
  type: 'area',
  settlement: { size: 'small town', watch: { text: 'Six Wardens with poles and nets.' } },
  gm: {
    text: {
      blocks: [
        { id: 'streets', p: 'Mud streets, where [[npc:mother-sedge|Mother Sedge]] counts the boats.' },
        { id: 'ferry', p: 'The ferry sinks at dawn.' },
        { id: 'sedge', title: 'Mother Sedge', box: [{ p: 'She counts the boats.' }], tap: { npc: 'mother-sedge' } },
        { id: 'polers', title: 'The Polers', box: [{ p: 'They own the ferry.' }], group: true },
        { id: 'pike', title: 'Old Pike', box: [{ p: 'He robs the drowned.' }], tap: { npc: 'old-pike' } },
        { id: 'tolls', title: 'Tolls', box: [{ lead: 'Tolls.', text: 'A herring for each crossing.' }] },
      ],
    },
  },
};
// The spots' own read, watched: which town it is asked of.
vi.mock('../modules/expedition/townSpots.ts', async (original) => {
  const real = await original<typeof import('../modules/expedition/townSpots.ts')>();
  return { ...real, loadTownSpots: vi.fn(real.loadTownSpots) };
});

const LOFT = { id: 'net-loft', name: 'The Net Loft', key: '3', type: 'location', parentId: 'reedmouth', offers: 'shop', gm: { text: { blocks: [{ id: 'nets', p: 'Nets hang from every beam.' }] } } };
const HUT = { id: 'heron-hut', name: 'Heron Hut', type: 'location', gm: { text: { blocks: [{ id: 'door', p: 'The door is tied with reed.' }] } } };

let world: FakeWorld;
let campaign: string;
let gm: CurrentUser;
let people: Record<'sam' | 'jo', { user: string; actor: string }>;

const refOf = (who: 'sam' | 'jo') => ({ id: people[who].actor, campaignId: campaign, ownerUserId: people[who].user });
/** A command by the GM; who is signed in now stays so. */
async function asGm(command: { name: string }, input: unknown) {
  const was = (await world.db.auth.getUser()).data.user?.id;
  world.signInAs(gm.id);
  const done = await runCommand(registry, world.db, gm, command as never, input as never);
  if (was) world.signInAs(was);
  if (!done.ok) throw new Error(`${command.name}: ${done.message}`);
}
const placeRow = (entryId: string) => world.tables.places.find((p) => p.campaign_id === campaign && p.pack_entry_id === entryId && !p.undone)!;
const rowOf = (rowId: string, entryId = 'reedmouth') => ({ campaignId: campaign, placeId: String(placeRow(entryId).id), group: 1, rowId });
const show = (rowId: string, entryId?: string) => asGm(showBookRow, rowOf(rowId, entryId));
const hide = (rowId: string, entryId?: string) => asGm(hideBookRow, rowOf(rowId, entryId));
const eye = (entry: typeof LOFT, shown: boolean) => asGm(showTownPlace, { campaignId: campaign, place: toPlace(placeRow('reedmouth'), null), entry: { key: `place:${entry.id}`, name: entry.name, group: 'shop' }, shown });
const go = (who: 'sam' | 'jo', to: string | null) => asGm(moveInTown, { campaignId: campaign, who: [refOf(who)], to });
const packEntry = (data: { id: string; name: string }) => ({ packId: 'pack-reed', packEntryId: data.id, name: data.name, data });
async function start(place: { id: string; name: string }) {
  world.signInAs(gm.id);
  await world.db.rpc('start_expedition' as never, { campaign, mode_id: 'dungeon' } as never);
  await asGm(setPlace, { campaignId: campaign, group: 1, name: '', packEntry: packEntry(place) });
}
async function end() {
  world.signInAs(gm.id);
  const trip = world.tables.expeditions.find((e) => e.campaign_id === campaign && !e.ended_at && !e.undone)!;
  const { error } = (await world.db.rpc('end_expedition' as never, { expedition: String(trip.id), seen_version: Number(trip.version) } as never)) as { error: unknown };
  if (error) throw new Error(JSON.stringify(error));
}
function addMap(entryId: string, name: string, visibility: 'all' | 'gm' = 'all') {
  world.tables.assets.push({ id: `asset-${entryId}`, campaign_id: campaign, kind: 'map', name, visibility });
  placeRow(entryId).map_asset_id = `asset-${entryId}`;
}

beforeEach(async () => {
  world = createFakeDb();
  forgetFileLinks();
  forgetCampaignSetting();
  forgetPackPlaces();
  sessionStorage.clear();
  localStorage.clear();
  window.history.replaceState(null, '', '/');
  const gmId = world.addPerson('priya@lantern.example', 'Priya');
  campaign = world.addCampaign('The Ash Barrows', gmId);
  gm = { id: gmId, roles: { [campaign]: 'gm' } } as CurrentUser;
  const join = (name: string, character: string) => {
    const user = world.addPerson(`${name.toLowerCase()}@lantern.example`, name);
    const actor = world.addCharacter(campaign, character, { ownerId: user });
    world.addMember(campaign, user, 'player', actor);
    return { user, actor };
  };
  people = { sam: join('Sam', 'Wren'), jo: join('Jo', 'Ash') };
  world.signInAs(gmId);
  world.tables.packs.push({ id: 'pack-reed', owner_user_id: gmId, campaign_id: null, name: 'The Reed Marches', kind: 'setting', version: '1', format_version: 4, source: '', notes: '', extra_meta: {}, updated_at: '2026-10-18T12:00:00Z' });
  world.tables.campaign_packs.push({ id: 'cp-reed', campaign_id: campaign, pack_id: 'pack-reed', pack_name: 'The Reed Marches', option_choices: {}, overrides: {}, priority: 1 });
  const entry = (kind: string, data: { id: string; name: string } & Record<string, unknown>) => world.tables.library_entries.push({ id: `entry-${data.id}`, pack_id: 'pack-reed', kind, pack_entry_id: data.id, name: data.name, data });
  for (const place of [TOWN, LOFT, HUT]) entry('location', place);
  entry('npc', { id: 'mother-sedge', name: 'Mother Sedge', role: 'the harbour keeper', statBlockId: 'drowner', playerView: { description: 'She counts the boats.' } });
  entry('npc', { id: 'old-pike', name: 'Old Pike', role: 'a poler' });
  entry('statBlock', { id: 'drowner', name: 'Sedge the Drowner' });
  await start(TOWN);
});
afterEach(() => {
  vi.restoreAllMocks();
  cleanup();
});

type User = ReturnType<typeof userEvent.setup>;
async function openAs(who: 'sam' | 'jo', heading = 'Reedmouth'): Promise<User> {
  world.signInAs(people[who].user);
  const user = userEvent.setup();
  render(<Root db={world.db} />);
  await user.click(await screen.findByRole('button', { name: /The Ash Barrows/ }));
  await openTab(user, 'Scene');
  await waitFor(() => expect(page()).toBeTruthy());
  await within(page()!).findByRole('heading', { name: heading });
  return user;
}
const page = () => document.querySelector<HTMLElement>('.town-page--player');
const button = (name: string | RegExp) => within(page()!).getByRole('button', { name });
const noButton = (name: string | RegExp) => within(page()!).queryByRole('button', { name });
const tiles = () => [...document.querySelectorAll('.book-tile')].map((tile) => tile.getAttribute('aria-label'));
const says = async (user: User, tile: string, words: string) => {
  await user.click(button(tile));
  expect(await screen.findByText(words)).toBeTruthy();
  await user.keyboard('{Escape}');
  await waitFor(() => expect(screen.queryByText(words)).toBeNull());
};

describe('the town round a place, where no read names it', () => {
  const spot = (at: number, placeId: string, name: string, kind: string, above: { at: number; name: string; kind: string }[] = []) => ({ group: 1, at, placeId, name, kind, above });
  const MARSH = { at: 1, name: 'The Low Marsh', kind: 'region' };
  const TOWN_ABOVE = { at: 2, name: 'Reedmouth', kind: 'area' };
  const YARD = { at: 3, name: 'Eel Yard', kind: 'location' };
  const named = (name: string) => ({ key: `place:${name}`, name, mapNumber: null, inKey: false, listed: true, shop: false, service: false, common: false });
  const marsh = spot(1, 'p-marsh', 'The Low Marsh', 'region');
  const town = spot(2, 'p-town', 'Reedmouth', 'area', [MARSH]);
  const yard = spot(3, 'p-yard', 'Eel Yard', 'location', [MARSH, TOWN_ABOVE]);
  const NONE = { name: 'The town', placeId: null };

  // Purpose (TWN2; review of #2840): the town is the nearest place above; a yard of the town that holds the shop, and a region,
  // are none. With nothing else above, the trail says "The town", and never another place's name.
  it.each([
    ['the town itself', [marsh, town, spot(4, 'p-shop', 'The Net Loft', 'location', [MARSH, TOWN_ABOVE])], { name: 'Reedmouth', placeId: 'p-town' }],
    ['the town round a yard of it', [marsh, town, yard, spot(4, 'p-shop', 'The Net Loft', 'location', [MARSH, TOWN_ABOVE, YARD])], { name: 'Reedmouth', placeId: 'p-town' }],
    ['no region, with the town not named', [marsh, spot(4, 'p-shop', 'The Net Loft', 'location', [MARSH])], NONE],
    ['the town by its name, when the group never visited its page', [spot(4, 'p-shop', 'The Net Loft', 'location', [MARSH, TOWN_ABOVE])], { name: 'Reedmouth', placeId: null }],
    ['nothing, with no place above', [spot(4, 'p-shop', 'The Net Loft', 'location')], NONE],
  ])('is %s', (_what, visited, round) => {
    expect(townRound(visited, 'p-shop', [named('The Net Loft'), named('Eel Yard')])).toEqual(round);
  });
});

describe('a player’s page of a town', () => {
  // Purpose (L1, M110; twn-2): the name alone, the grey tiles with their words, and nothing that says there is more.
  it('shows the name of a town with nothing open, and nothing that tells of more', async () => {
    await end();
    const user = await openAs('sam');
    expect(tiles()).toEqual([]);
    expect(within(page()!).getByRole('region', { name: 'Where you are: Reedmouth' }).textContent).toBe('Reedmouth');
    for (const word of ['Map', 'Shops', 'Services']) expect(button(word).getAttribute('aria-disabled')).toBe('true');
    await says(user, 'Map', 'You have no map of this place.');
    await says(user, 'Shops', 'You know of no shops here.');
    await says(user, 'Services', 'You know of no services here.');
    for (const word of [/^Light/, /^Move on/, /^Region/, /^Quest/, /^Adventure/, /^Caller/, /^Next turn/, /^Rules/, /^Encounter/]) expect(noButton(word)).toBeNull();
    for (const secret of [...SECRETS, 'Tolls', 'herring']) expect(document.body.innerHTML).not.toContain(secret);
  });

  // Purpose (L1, #2249; the ticket's "a person's name is plain words"): what is open stands whole, all tiles look the same.
  it('shows the open words whole, a name as plain words, and the open boxes as tiles of one look', async () => {
    for (const row of ['streets', 'sedge', 'tolls']) await show(row);
    await end();
    const user = await openAs('sam');
    const words = await within(page()!).findByText(/Mud streets, where/);
    expect(words.textContent).toBe('Mud streets, where Mother Sedge counts the boats.');
    expect(words.querySelector('a, button, [role="link"]')).toBeNull();
    expect(tiles()).toEqual(['Mother Sedge', 'Tolls']);
    expect(document.querySelector('.book-tile__icon')).toBeNull();
    const looks = [...document.querySelectorAll('.book-tile')].map((tile) => [tile.className, tile.querySelectorAll('svg').length]);
    expect(looks[0]).toEqual(looks[1]);
    for (const secret of SECRETS) expect(document.body.innerHTML).not.toContain(secret);

    // Two start minimized; the one opened is open at the next visit, for this person only.
    expect(button('Tolls').getAttribute('aria-expanded')).toBe('false');
    await user.click(button('Tolls'));
    expect(screen.getByText('A herring for each crossing.')).toBeTruthy();
    cleanup();
    await openAs('sam');
    expect(await screen.findByText('A herring for each crossing.')).toBeTruthy();
    expect(screen.queryByText('She counts the boats.')).toBeNull();
    cleanup();
    await openAs('jo');
    await waitFor(() => expect(tiles()).toEqual(['Mother Sedge', 'Tolls']));
    expect(screen.queryByText('A herring for each crossing.')).toBeNull();
  });

  // Purpose (L1): a person of whom only the name may be read is a head alone, with nothing to open that would tell of more.
  it('shows a person whose words the pack keeps by the name alone', async () => {
    await show('tolls');
    await show('pike');
    await end();
    await openAs('sam');
    await waitFor(() => expect(tiles()).toEqual(['Old Pike', 'Tolls']));
    expect(document.querySelector('.book-tile')!.textContent).toBe('Old Pike');
    expect(noButton('Old Pike')).toBeNull();
    expect(document.body.innerHTML).not.toContain('robs');
  });

  // Purpose (#2249; "a shut eye takes the words off at the next read"; F47): one alone stands open with no fold and says its
  // name once; shut, it goes.
  it('stands one tile alone open, and takes it off when its eye is shut', async () => {
    for (const row of ['streets', 'tolls']) await show(row);
    await end();
    await openAs('sam');
    expect(await screen.findByText('A herring for each crossing.')).toBeTruthy();
    expect(noButton('Tolls')).toBeNull();
    // Its words begin with its name again; the page says it once (F47).
    expect(document.querySelector('.book-tile')!.textContent).toBe('TollsA herring for each crossing.');
    await act(() => hide('tolls'));
    await waitFor(() => expect(tiles()).toEqual([]));
    expect(document.body.innerHTML).not.toContain('herring');
    expect(within(page()!).getByText(/Mud streets/)).toBeTruthy();
  });

  // Purpose (L5): the grey tile says the same of a town that has no shop as of one whose shop is hidden; a known shop fills it.
  it('fills Shops when a shop is known, and offers Places without a map', async () => {
    await end();
    await eye(LOFT, true);
    const user = await openAs('sam');
    await waitFor(() => expect(button('Shops').getAttribute('aria-disabled')).toBeNull());
    expect(button('Services').getAttribute('aria-disabled')).toBe('true');
    expect(noButton('Map')).toBeNull();
    await user.click(button('Shops'));
    expect(within(screen.getByRole('dialog', { name: 'Shops' })).getByText('The Net Loft')).toBeTruthy();
    await user.keyboard('{Escape}');
    await user.click(button('Places'));
    expect(within(screen.getByRole('dialog', { name: 'Places' })).getByRole('button', { name: /The Net Loft/ })).toBeTruthy();
    await user.keyboard('{Escape}');
    await act(() => eye(LOFT, false));
    await waitFor(() => expect(button('Shops').getAttribute('aria-disabled')).toBe('true'));
    await says(user, 'Shops', 'You know of no shops here.');
    expect(document.body.innerHTML).not.toContain('Net Loft');
  });

  // Purpose (L4): the shared map stands in the top row after the expedition; one the GM keeps does not.
  it('has the town’s map once the GM shares it, and says nothing of one that is not shared', async () => {
    addMap('reedmouth', 'Reedmouth, drawn', 'gm');
    await show('streets');
    await end();
    await openAs('sam');
    expect(button('Map').getAttribute('aria-disabled')).toBe('true');
    expect(document.body.innerHTML).not.toContain('Reedmouth, drawn');
    cleanup();
    world.tables.assets.find((a) => a.id === 'asset-reedmouth')!.visibility = 'all';
    await openAs('sam');
    await waitFor(() => expect(document.querySelector('.town-page__map .map-tile')).toBeTruthy());
    expect(noButton('Map')).toBeNull();
  });

  // Purpose (L3, M56): each player reads the place of their own character: its name alone, then its open words.
  it('shows a place in the town to the player whose character is there, and to nobody else', async () => {
    await show('streets');
    await end();
    await asGm(placeFromPack, { campaignId: campaign, entry: packEntry(LOFT) });
    await go('sam', 'place:net-loft');
    // With its number on the map, which the move told them (M56).
    await openAs('sam', '3. The Net Loft');
    expect(within(page()!).queryByText(/Mud streets/)).toBeNull();
    // The two lists are the town's own page's.
    expect(noButton('Shops')).toBeNull();
    await act(() => show('nets', 'net-loft'));
    expect(await screen.findByText('Nets hang from every beam.')).toBeTruthy();
    cleanup();
    await openAs('jo');
    expect(await screen.findByText(/Mud streets/)).toBeTruthy();
    expect(button('Shops')).toBeTruthy();
    for (const secret of ['Net Loft', 'Nets hang']) expect(document.body.innerHTML).not.toContain(secret);
  });

  // Purpose (TWN1, TWN14, #2245, #2751): the one who stays reads the town and its map, with the spots told to them; the
  // party's map and Scene are not theirs. The other travels.
  it('keeps the town and its map for one who stays while the party is away', async () => {
    await show('streets');
    addMap('reedmouth', 'Reedmouth, drawn');
    await end();
    const asked = vi.mocked(loadTownSpots);
    await go('jo', 'place:net-loft');
    await go('jo', null);
    const ash = world.tables.actors.find((a) => a.id === people.jo.actor)!;
    ash.status = 'archived';
    await start(HUT);
    ash.status = 'active';
    addMap('heron-hut', 'The hut, drawn');
    await show('door', 'heron-hut');
    const jo = await openAs('jo');
    await waitFor(() => expect(document.querySelectorAll('.map-tile')).toHaveLength(1));
    await jo.click(await within(document.querySelector<HTMLElement>('.town-page__map')!).findByRole('button', { name: /map/i }));
    // The spots are asked of the town they stay in, not of the group.
    await waitFor(() => expect(asked.mock.calls.at(-1)?.[4]).toBe(placeRow('reedmouth').id));
    await jo.keyboard('{Escape}');
    for (const secret of ['Heron Hut', 'tied with reed', 'The hut, drawn']) expect(document.body.innerHTML).not.toContain(secret);
    cleanup();
    world.signInAs(people.sam.user);
    const user = userEvent.setup();
    render(<Root db={world.db} />);
    await user.click(await screen.findByRole('button', { name: /The Ash Barrows/ }));
    await openTab(user, 'Scene');
    expect(await screen.findByText('The door is tied with reed.')).toBeTruthy();
    expect(page()).toBeNull();
  });

  // Purpose: on an expedition whose group stands in a town that is shown, the page is the town's too.
  it('stands on an expedition once something of the town is shown', async () => {
    await show('streets');
    await show('tolls');
    // The first place shown opens the town to the group (#2098).
    await showInTown(world, gm.id, campaign, [{ key: 'place:net-loft', name: LOFT.name, group: 'shop' }]);
    await openAs('sam');
    expect(await screen.findByText(/Mud streets/)).toBeTruthy();
    expect(tiles()).toEqual(['Tolls']);
    expect(noButton(/^Move on/)).toBeNull();
    await waitFor(() => expect(button('Shops').getAttribute('aria-disabled')).toBeNull());
    expect(button('Services').getAttribute('aria-disabled')).toBe('true');
    for (const secret of ['The ferry sinks', 'The Polers', 'They own', 'Sedge the Drowner']) expect(document.body.innerHTML).not.toContain(secret);
  });

  // Purpose (C15f): the GM's view as the player reads as that player: the same page, and nothing the player lacks.
  it('is the same page in the GM’s view as the player', async () => {
    for (const row of ['streets', 'tolls']) await show(row);
    await end();
    world.signInAs(gm.id);
    render(
      <ToastHost>
        <PartyGroups db={world.db} user={gm} campaign={{ id: campaign, name: 'The Ash Barrows', role: 'gm', line: null }} player={people.sam.user} />
      </ToastHost>,
    );
    expect(await screen.findByText(/Mud streets/)).toBeTruthy();
    await waitFor(() => expect(tiles()).toEqual(['Tolls']));
    expect(button('Shops').getAttribute('aria-disabled')).toBe('true');
    for (const secret of SECRETS) expect(document.body.innerHTML).not.toContain(secret);
  });

  /** Sam's page with Wren at a shop of the town, which has two; `at` null: who is where, and the names, are read again. */
  const samsPage = () => {
    const { user, actor } = people.sam;
    const named = (key: string, name: string) => ({ key, name, mapNumber: null, inKey: false, listed: true, shop: true, service: false, common: false });
    const names = [named('place:net-loft', 'The Net Loft'), named('place:eel-hut', 'The Eel Hut')];
    return (at: string | null, name: string) => (
      <PlayersTownPage
        db={world.db}
        userId={user}
        campaignId={campaign}
        group={1}
        place={{ placeId: '', name }}
        bookRows={[]}
        visited={[]}
        knowledge={[]}
        rules={[]}
        map={null}
        known={at === null ? null : townKnownFrom(names, false)}
        moves={{ user: { id: user, roles: { [campaign]: 'player' } } as CurrentUser, reader: user, townId: at && 'town', stands: null, names: at ? names : [], townName: at && 'Reedmouth', people: at ? [{ id: actor, name: 'Wren', initials: 'W', portraitAssetId: null, ownerUserId: user, at }] : [], suggests: true }}
        trade={{ rules: { services: [], lodgings: [], lifestyles: [] }, lifestyle: false, character: { id: actor, campaignId: campaign, ownerUserId: user, name: 'Wren' }, unread: null }}
      />
    );
  };

  // Purpose (review of #2840): a player who reads the town's page from a shop keeps it while who is where is read again, as
  // when the GM opens an eye: not read yet is not moved. Once the answer has the character elsewhere, the reading ends.
  it('keeps the town’s page while who is where is read again', async () => {
    const drawn = samsPage();
    const { rerender } = render(drawn('place:net-loft', 'The Net Loft'));
    const title = (name: string) => expect(screen.getByRole('heading', { name })).toBeTruthy();
    await userEvent.setup().click(screen.getByRole('button', { name: 'Reedmouth' }));
    title('Reedmouth');
    rerender(drawn(null, 'The Net Loft'));
    title('Reedmouth');
    rerender(drawn('place:net-loft', 'The Net Loft'));
    title('Reedmouth');
    rerender(drawn('place:eel-hut', 'The Eel Hut'));
    title('The Eel Hut');
  });

  // Purpose (#2843): while the town's names are read again the list Places says that it loads: it is not empty, and a name from
  // before, which may be shut since, does not stand in it. Then the names come.
  it('says that Places loads while the names are read again', async () => {
    const drawn = samsPage();
    const { rerender } = render(drawn('place:net-loft', 'The Net Loft'));
    await userEvent.setup().click(screen.getByRole('button', { name: 'Places' }));
    const list = within(await screen.findByRole('dialog', { name: 'Places' }));
    const stands = () => ({ hut: list.queryByText('The Eel Hut') !== null, loads: list.queryByRole('status', { name: 'Reading the places here' }) !== null });
    expect(stands()).toEqual({ hut: true, loads: false });
    rerender(drawn(null, 'The Net Loft'));
    expect(stands()).toEqual({ hut: false, loads: true });
    rerender(drawn('place:net-loft', 'The Net Loft'));
    expect(stands()).toEqual({ hut: true, loads: false });
  });

  // Purpose (M117): a place that couldn't be read says so in the card, and Try again asks again.
  it('says that the place could not be read', async () => {
    const retried = vi.fn();
    render(<PlayersTownUnread onRetry={retried} />);
    expect(screen.getByRole('alert').textContent).toContain('Couldn’t read this place. Check your connection and try again.');
    await userEvent.setup().click(screen.getByRole('button', { name: 'Try again' }));
    expect(retried).toHaveBeenCalledOnce();
  });

  // Purpose (M120): without a connection the page stays as the device has it, and says so; back online the mark goes.
  it('stays offline, under a mark', async () => {
    await show('streets');
    await end();
    await openAs('sam');
    const mark = () => page()!.querySelector('.offline-mark');
    expect(mark()).toBeNull();
    act(() => goOnline(false));
    expect(mark()?.textContent).toContain('Offline');
    expect(within(page()!).getByText(/Mud streets/)).toBeTruthy();
    act(() => goOnline(true));
    expect(mark()).toBeNull();
  });
});
