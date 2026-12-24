// @vitest-environment jsdom
// The players' Scene in the GM's frame (scene-build SB14, #1683; page 97, 97-P1, 97-P3, 97-Q1, 97-Q2). Against the
// stand-in database, with invented places and characters. What it checks, in plain words:
//   * who gets the page: every player, whatever the party does; never the GM;
//   * the order of the areas in the page, which is the phone's (97-Q1);
//   * the tiles: Caller, Weather, Light; Adventure, Move on; none with nothing behind it (Quest never);
//   * ⋯ holds "Edit marching order" only, and opens the list;
//   * one group at a time, with the chips where a player's characters are in more than one;
//   * the band's own facts are left out from the first draw, the loading too, and come back when the page can't be read;
//   * before anything of the place is shown: "Somewhere new", no empty box, nothing of the place's name on the page;
//   * loading: still bars where the marching order and the card will be.
import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { runCommand, type CurrentUser } from '../core/commands.ts';
import { chooseGroup } from '../modules/expedition/groupPlay.ts';
import { addPiece, loadGroupPlaces, setPlace, showPiece } from '../modules/expedition/placePlay.ts';
import { createFakeDb, type FakeWorld } from '../testing/fakeDb.ts';
import { ToastHost } from '../ui/ToastHost.tsx';
import { createAppRegistry } from './commandRegistry.ts';
import { PartyGroups } from './PartyGroups.tsx';
import type { Fact } from '../modules/expedition/sceneTop.ts';
import { PlayersSceneFacts, PlayersSceneFactsContext, PlayersSceneLoading, PlayersScenePage, type PlayersSceneFactsView } from './PlayersScenePage.tsx';

vi.mock('./services.ts', async () => {
  const { createAppRegistry: registryOf } = await import('./commandRegistry.ts');
  return { db: null, missingSettings: [], registry: registryOf() };
});

let world: FakeWorld;
beforeEach(() => {
  world = createFakeDb();
});
afterEach(() => cleanup());

const PLACE = 'The Moth Gallery';

/** A table of two: the GM and Sam, whose character Wren is on an expedition at a place nobody has been shown. */
async function table() {
  const gm = world.addPerson('priya@lantern.example', 'Priya');
  const sam = world.addPerson('sam@lantern.example', 'Sam');
  const campaign = world.addCampaign('The Ash Barrows', gm);
  const wren = world.addCharacter(campaign, 'Wren', { ownerId: sam });
  world.addMember(campaign, sam, 'player', wren);
  const users = { gm: { id: gm, roles: { [campaign]: 'gm' } } as CurrentUser, sam: { id: sam, roles: { [campaign]: 'player' } } as CurrentUser };
  world.signInAs(gm);
  const started = (await world.db.rpc('start_expedition' as never, { campaign, mode_id: 'dungeon' } as never)) as unknown as { data: { id: string } | null };
  const registry = createAppRegistry();
  await runCommand(registry, world.db, users.gm, setPlace, { campaignId: campaign, group: 1, name: PLACE, placeId: null, packEntry: null });
  const rowNow = async () => (await loadGroupPlaces(world.db, campaign, started.data!.id))!.get(1)!;
  const placeId = (await rowNow()).place!.id;
  await runCommand(registry, world.db, users.gm, addPiece, { campaignId: campaign, placeId, kind: 'description', text: 'Dusty frames and a draught.' });
  /** The GM taps the first piece's eye. */
  const showFirst = async () => {
    world.signInAs(gm);
    const row = await rowNow();
    const shown = await runCommand(registry, world.db, users.gm, showPiece, { campaignId: campaign, row, piece: row.pieces[0]! });
    expect(shown.ok).toBe(true);
  };
  /** The GM's copy of a map, tied to this place, its eye open (`shown`) or closed: as place.addMap and place.setMap leave it. */
  const addMap = async (shown: boolean) => {
    world.signInAs(gm);
    world.tables.assets.push({ id: 'asset-moth-plan', campaign_id: campaign, kind: 'map', name: 'The Moth Gallery, a plan', visibility: shown ? 'all' : 'gm' });
    await world.db.storage.from('campaign-files').upload(`${campaign}/asset-moth-plan`, new Blob(['a plan'], { type: 'image/svg+xml' }));
    world.tables.places.find((p) => p.id === placeId)!.map_asset_id = 'asset-moth-plan';
  };
  /** The GM moves the group on to a place typed by hand, not shown. */
  const moveOn = async () => {
    world.signInAs(gm);
    await runCommand(registry, world.db, users.gm, setPlace, { campaignId: campaign, group: 1, name: 'The Cellar Stair', placeId: null, packEntry: null });
  };
  return { gm, sam, campaign, users, showFirst, addMap, moveOn };
}

function open(t: Awaited<ReturnType<typeof table>>, who: 'gm' | 'sam', more: { view?: PlayersSceneFactsView; menuPlace?: HTMLElement } = {}) {
  world.signInAs(t[who]);
  const campaign = { id: t.campaign, name: 'The Ash Barrows', role: who === 'gm' ? ('gm' as const) : ('player' as const), line: null };
  return render(
    <ToastHost>
      <PlayersSceneFactsContext.Provider value={more.view ?? null}>
        <PartyGroups db={world.db} user={t.users[who]} campaign={campaign} menuPlace={more.menuPlace} />
      </PlayersSceneFactsContext.Provider>
    </ToastHost>,
  );
}

const area = (container: HTMLElement, name: 'top' | 'bottom' | 'marching' | 'card' | 'map') => container.querySelector<HTMLElement>(`.players-page__area[data-area="${name}"]`)!;
const tilesOf = (row: HTMLElement) => [...row.querySelectorAll('.raised-tile__word')].map((w) => w.textContent);

describe("the players' Scene, the page's structure (SB14)", () => {
  // Purpose (97-Q1, 97-Q2): the areas stand in the page in the phone's order, so a phone and a screen reader get the
  // tiles before what there is to read; the page stands in the book's faces, as the top above it.
  it('holds its areas in the phone’s order, in the book’s faces', () => {
    const { container } = render(<PlayersScenePage card={<p>The place</p>} top={<p>Now</p>} map={<p>The map</p>} marching={<p>The order</p>} bottom={<p>To do</p>} />);
    expect([...container.querySelectorAll('.book-faces .players-page__area')].map((a) => a.textContent)).toEqual(['Now', 'To do', 'The order', 'The place', 'The map']);
  });

  // Purpose (P13; PL9): while the page loads, still bars stand where the marching order and the card will be.
  it('shows still bars while it loads', () => {
    const { container } = render(<PlayersSceneLoading />);
    expect(within(area(container, 'card')).getByRole('status', { name: 'Loading where you are' })).toBeTruthy();
    expect(within(area(container, 'marching')).getByRole('status', { name: 'Loading the marching order' })).toBeTruthy();
  });
});

describe("the players' Scene on the party's page (SB14)", () => {
  // Purpose (mc-28b, mc-50; hard rule 5): before the GM shows anything of the place, a player reads "Somewhere new" with
  // no empty box beside it, in words with no "Spot" or "Site" (p2p-1); the place's name is nowhere on the page.
  it('before anything is shown: Somewhere new, no empty box, no name of the place', async () => {
    const t = await table();
    const { container } = open(t, 'sam');
    const card = within((await screen.findByRole('heading', { name: 'Somewhere new' })).closest<HTMLElement>('[data-area="card"]')!);
    expect(card.getByText('Your GM hasn’t described this place yet.')).toBeTruthy();
    await waitFor(() => expect(area(container, 'map').childElementCount).toBe(0));
    expect(await within(area(container, 'marching')).findByRole('heading', { name: 'Marching order' })).toBeTruthy();
    expect(container.textContent).not.toMatch(/\b(spot|site)s?\b/i);
    expect(container.textContent).not.toContain(PLACE);
    expect(container.textContent).not.toContain('Dusty frames');
  });

  // Purpose (97-P1): once the GM shows a piece, the place and that piece stand in the card's area, with today's Split
  // party under them.
  it('once a piece is shown: the place in the card, Split party under it', async () => {
    const t = await table();
    await t.showFirst();
    const { container } = open(t, 'sam');
    const place = await screen.findByRole('heading', { name: PLACE });
    const card = within(area(container, 'card'));
    expect(card.getByText('Dusty frames and a draught.')).toBeTruthy();
    expect(card.queryByRole('heading', { name: 'Somewhere new' })).toBeNull();
    expect(place.compareDocumentPosition(card.getByRole('button', { name: 'Split party' })) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  // Purpose ("A tile with nothing behind it yet is not drawn"): with no facts, the rows hold the Caller, Adventure and
  // Move on alone (Quest comes with the player's own screen: questSheet.test.tsx); with them, Caller, Weather, Light in
  // 97-P1's order, and a tap on a fact's tile opens that fact.
  it('draws only the tiles with something behind them, and a fact’s tile opens the fact', async () => {
    const t = await table();
    const bare = open(t, 'sam');
    await screen.findByRole('heading', { name: 'Somewhere new' });
    expect(tilesOf(area(bare.container, 'top'))).toEqual(['No caller']);
    expect(tilesOf(area(bare.container, 'bottom'))).toEqual(['Adventure', 'Move on']);
    bare.unmount();
    const fact = (id: Fact['id'], label: string, value: string): Fact => ({ id, label, value, sub: null, state: 'quiet', warn: false, die: null });
    const onOpen = vi.fn();
    const { container } = open(t, 'sam', { view: { time: { label: 'Dungeon', figure: 'Turn 3' }, facts: [fact('light', 'Light', 'Rushlight'), fact('weather', 'Weather', 'Drizzle'), fact('check', 'Encounter check', 'Every 2 turns')], onOpen, claim: () => undefined } });
    await screen.findByRole('heading', { name: 'Somewhere new' });
    const top = area(container, 'top');
    expect(tilesOf(top)).toEqual(['No caller', 'Drizzle', 'Light']);
    await userEvent.click(within(top).getByRole('button', { name: 'Light: Rushlight.' }));
    await userEvent.click(within(top).getByRole('button', { name: 'Weather: Drizzle.' }));
    expect(onOpen.mock.calls).toEqual([['light'], ['weather']]);
    // The fact with no tile of its own is on the time tile, under the card, and the two are not said twice there.
    const time = within(area(container, 'card')).getByRole('group', { name: 'The time' });
    expect(within(time).getAllByRole('button').map((b) => b.getAttribute('aria-label'))).toEqual(['Encounter check: Every 2 turns.']);
  });

  // Purpose (97-P1, 97-P5): the caller's whole name is on the tile; a player's tap opens Vote and Notes under the row,
  // never the choice of a caller, which is the GM's, and a second tap folds them away.
  it('names the caller, and a player’s tap opens Vote and Notes, never the choice of a caller', async () => {
    const t = await table();
    const wren = world.tables.actors.find((a) => a.name === 'Wren')!.id;
    const campaign = world.tables.campaigns.find((c) => c.id === t.campaign)!;
    campaign.settings = { ...(campaign.settings as object | null), caller: wren };
    open(t, 'sam');
    const caller = await screen.findByRole('button', { name: 'Caller: Wren', expanded: false });
    await userEvent.click(caller);
    expect(within(screen.getByRole('group', { name: 'Caller' })).getAllByRole('button').map((b) => b.textContent)).toEqual(['Vote', 'Notes']);
    expect(screen.queryByRole('group', { name: 'Choose the caller' })).toBeNull();
    await userEvent.click(caller);
    expect(screen.queryByRole('button', { name: 'Notes' })).toBeNull();
  });

  // Purpose ("⋯ holds 'Edit marching order' only"; 97-P3): in the place the top row gives it, the ⋯ has the one item,
  // which opens the list; the card then holds no second way in.
  it('puts Edit marching order alone in the top row’s ⋯, and it opens the list', async () => {
    const t = await table();
    const place = document.body.appendChild(document.createElement('div'));
    const { container } = open(t, 'sam', { menuPlace: place });
    await userEvent.click(await within(place).findByRole('button', { name: 'Scene options' }));
    const items = [...place.querySelectorAll('.more-menu__item')];
    expect(items.map((i) => i.textContent)).toEqual(['Edit marching order']);
    expect(within(container).queryByRole('button', { name: 'Edit marching order' })).toBeNull();
    await userEvent.click(items[0]!);
    expect(await screen.findByRole('dialog', { name: 'Marching order' })).toBeTruthy();
    place.remove();
  });

  // Purpose ("While the page loads, no old row shows for a moment"): the page says it holds the facts in its first
  // draw, before anything is read, so the band leaves its own row out from the start; when the party can't be read it
  // gives them back, so the facts are not lost.
  it('holds the facts from its first draw, and gives them back when the party can’t be read', async () => {
    const t = await table();
    const claim = vi.fn();
    const view: PlayersSceneFactsView = { time: null, facts: [], onOpen: () => undefined, claim };
    const page = open(t, 'sam', { view });
    expect(screen.getByRole('status', { name: 'Loading where you are' })).toBeTruthy();
    expect(claim.mock.calls).toEqual([[true]]);
    await screen.findByRole('heading', { name: 'Somewhere new' });
    expect(claim).toHaveBeenLastCalledWith(true);
    page.unmount();
    expect(claim).toHaveBeenLastCalledWith(false);
  });

  // Purpose: the GM's Scene is untouched: the GM's own place page, and none of the players' "nothing yet" cards.
  it('leaves the GM’s Scene as it is', async () => {
    const t = await table();
    const { container } = open(t, 'gm');
    expect(await screen.findByRole('heading', { name: PLACE })).toBeTruthy();
    expect(container.querySelector('.players-page')).toBeNull();
    expect(screen.queryByRole('heading', { name: 'Somewhere new' })).toBeNull();
  });

  // Purpose ("Players get the same page"): with no expedition under way a player has the page too, with the Caller and the
  // marching order, and no Move on, as there is nowhere to move from.
  it('is a player’s between expeditions too, with no Move on', async () => {
    const gm = world.addPerson('priya@lantern.example', 'Priya');
    const sam = world.addPerson('sam@lantern.example', 'Sam');
    const campaign = world.addCampaign('The Ash Barrows', gm);
    world.addMember(campaign, sam, 'player', world.addCharacter(campaign, 'Wren', { ownerId: sam }));
    world.signInAs(sam);
    const { container } = render(
      <ToastHost>
        <PartyGroups db={world.db} user={{ id: sam, roles: { [campaign]: 'player' } } as CurrentUser} campaign={{ id: campaign, name: 'The Ash Barrows', role: 'player', line: null }} />
      </ToastHost>,
    );
    expect(await screen.findByRole('heading', { name: 'Marching order' })).toBeTruthy();
    expect(tilesOf(area(container, 'top'))).toEqual(['No caller']);
    expect(tilesOf(area(container, 'bottom'))).toEqual(['Adventure']);
    expect(screen.queryByRole('heading', { name: 'Somewhere new' })).toBeNull();
  });

  // Purpose (town-rest K1, TC14): the town no longer decides the page, so a failed read of the towns during an
  // expedition leaves the players' page standing (it kept today's one column before, review nit 2). Since perf P2 the
  // towns come in the Scene's one read (scene_for_players): their failure is a read with no answer, which keeps the
  // page as it was (pst-4).
  it('keeps the players’ page when the towns can’t be read', async () => {
    const t = await table();
    const { container } = open(t, 'sam');
    expect(await screen.findByRole('heading', { name: 'Somewhere new' })).toBeTruthy();
    const real = world.db.rpc.bind(world.db) as (name: string, args: unknown) => unknown;
    const spy = vi.spyOn(world.db, 'rpc').mockImplementation(((name: string, args: unknown) =>
      name === 'scene_town' || name === 'scene_town_here' ? Promise.resolve({ data: null, error: { message: 'The network dropped.' } }) : real(name, args)) as never);
    // The device comes back: the Scene reads again, and the towns fail.
    window.dispatchEvent(new Event('online'));
    await waitFor(() => expect(spy).toHaveBeenCalledWith('scene_town', expect.anything()));
    await waitFor(() => expect(spy.mock.results.length).toBeGreaterThan(3));
    expect(container.querySelector('.players-page')).toBeTruthy();
    expect(screen.getByRole('heading', { name: 'Somewhere new' })).toBeTruthy();
    expect(screen.queryByText("Couldn't load the party's groups. Check your connection and try again.")).toBeNull();
  });

  // Purpose (SB14: the page shows one group): a player whose characters are in two groups sees one group's page, with
  // chips for their own groups only, never a third; a chip shows the other group's place. One Move on, the accent.
  it('shows one group at a time to a player with characters in two groups', async () => {
    const t = await table();
    await t.showFirst();
    world.signInAs(t.gm);
    const moss = world.addCharacter(t.campaign, 'Moss', { ownerId: t.sam });
    const jo = world.addPerson('jo@lantern.example', 'Jo');
    const ash = world.addCharacter(t.campaign, 'Ash', { ownerId: jo });
    world.addMember(t.campaign, jo, 'player', ash);
    const joUser = { id: jo, roles: { [t.campaign]: 'player' } } as CurrentUser;
    const alone = async (user: CurrentUser, id: string) => {
      world.signInAs(user.id);
      const split = await runCommand(createAppRegistry(), world.db, user, chooseGroup, { character: { id, campaignId: t.campaign, ownerUserId: user.id }, group: null });
      expect(split.ok).toBe(true);
    };
    await alone(t.users.sam, moss);
    await alone(joUser, ash);
    // Moss moves on alone, to a place not shown.
    world.signInAs(t.gm);
    expect((await runCommand(createAppRegistry(), world.db, t.users.gm, setPlace, { campaignId: t.campaign, group: 2, name: 'The Weir’s Throat', placeId: null, packEntry: null })).ok).toBe(true);
    const { container } = open(t, 'sam');
    expect(await screen.findByRole('heading', { name: PLACE })).toBeTruthy();
    const chips = within(screen.getByRole('group', { name: 'Group in focus' }));
    expect(chips.getAllByRole('button').map((b) => b.textContent)).toEqual(['✓ Group 1, 1', 'Group 2, 1']);
    await userEvent.click(chips.getByRole('button', { name: 'Group 2, 1' }));
    expect(await screen.findByRole('heading', { name: 'Somewhere new' })).toBeTruthy();
    expect(screen.queryByRole('heading', { name: PLACE })).toBeNull();
    expect(container.textContent).not.toContain('Weir');
    expect(screen.getAllByRole('button', { name: 'Move on' }).map((b) => b.classList.contains('raised-tile--accent'))).toEqual([true]);
  });
});

describe("the marching order as a player sees it, split (P8; page 18, PL6; ap-10)", () => {
  /** Jo joins with Ash, then takes Ash off to a group of their own; the GM names that group's place. */
  async function splitTable() {
    const t = await table();
    const jo = world.addPerson('jo@lantern.example', 'Jo');
    world.signInAs(t.gm);
    const ash = world.addCharacter(t.campaign, 'Ash', { ownerId: jo });
    world.addMember(t.campaign, jo, 'player', ash);
    const joUser = { id: jo, roles: { [t.campaign]: 'player' } } as CurrentUser;
    world.signInAs(jo);
    const split = await runCommand(createAppRegistry(), world.db, joUser, chooseGroup, { character: { id: ash, campaignId: t.campaign, ownerUserId: jo }, group: null });
    expect(split.ok).toBe(true);
    world.signInAs(t.gm);
    const named = await runCommand(createAppRegistry(), world.db, t.users.gm, setPlace, { campaignId: t.campaign, group: 2, name: 'The Weir’s Throat', placeId: null, packEntry: null });
    expect(named.ok).toBe(true);
    return t;
  }

  // Purpose (PL6; ap-10): in a split party a player whose characters are in one group sees that group's order alone,
  // headed plain "Marching order", with one line naming who is elsewhere and never where: the other group's place is
  // nowhere on the page, and the other group's character has no circle.
  it('a player in one group: plain "Marching order", "Your group. Ash is elsewhere.", and nothing of where Ash is', async () => {
    const t = await splitTable();
    const { container } = open(t, 'sam');
    const order = await screen.findByRole('heading', { name: 'Marching order' });
    expect(area(container, 'marching').contains(order)).toBe(true);
    const card = within(order.closest('section')!);
    expect(await card.findByText('Your group. Ash is elsewhere.')).toBeTruthy();
    expect(card.getByRole('button', { name: /^Wren/ })).toBeTruthy();
    expect(card.queryByRole('button', { name: /^Ash/ })).toBeNull();
    expect(screen.queryByRole('heading', { name: /^Marching order: Group/ })).toBeNull();
    expect(container.textContent).not.toContain('Weir');
  });

  // Purpose: the GM keeps the group's name on each order and gets no "elsewhere" line (the GM's page is not PL6's).
  it('the GM keeps "Marching order: Group 1" and no line of who is elsewhere', async () => {
    const t = await splitTable();
    open(t, 'gm');
    expect(await screen.findByRole('heading', { name: 'Marching order: Group 1' })).toBeTruthy();
    expect(screen.queryByText(/elsewhere/)).toBeNull();
  });

  // Purpose: in a split party a player with no character marching is shown the first group's order, which is not
  // theirs: it keeps its group's name, "Marching order: Group 1", and there is no "Your group" line.
  it('a player with no character marching: "Marching order: Group 1", with no "Your group" line', async () => {
    const t = await splitTable();
    const kit = world.addPerson('kit@lantern.example', 'Kit');
    world.signInAs(t.gm);
    world.addMember(t.campaign, kit, 'player');
    world.signInAs(kit);
    const campaign = { id: t.campaign, name: 'The Ash Barrows', role: 'player' as const, line: null };
    render(
      <ToastHost>
        <PartyGroups db={world.db} user={{ id: kit, roles: { [t.campaign]: 'player' } } as CurrentUser} campaign={campaign} />
      </ToastHost>,
    );
    expect(await screen.findByRole('heading', { name: 'Marching order: Group 1' })).toBeTruthy();
    expect(screen.queryByText(/^Your group\./)).toBeNull();
    expect(screen.queryByText(/elsewhere/)).toBeNull();
  });

  // Purpose: a player with characters in two groups sees the order of the group in focus, which keeps its group's name,
  // and no "Your group" line (the chips name both groups).
  it('a player in two groups: the order in focus keeps its group’s name, with no "Your group" line', async () => {
    const t = await table();
    world.signInAs(t.gm);
    const moss = world.addCharacter(t.campaign, 'Moss', { ownerId: t.sam });
    world.signInAs(t.sam);
    expect((await runCommand(createAppRegistry(), world.db, t.users.sam, chooseGroup, { character: { id: moss, campaignId: t.campaign, ownerUserId: t.sam }, group: null })).ok).toBe(true);
    open(t, 'sam');
    expect(await screen.findByRole('heading', { name: 'Marching order: Group 1' })).toBeTruthy();
    expect(screen.queryByRole('heading', { name: 'Marching order: Group 2' })).toBeNull();
    expect(screen.queryByText(/^Your group\./)).toBeNull();
    await userEvent.click(screen.getByRole('button', { name: 'Group 2, 1' }));
    expect(await screen.findByRole('heading', { name: 'Marching order: Group 2' })).toBeTruthy();
  });
});

describe("the players' place card on the page (P4)", () => {
  /** Sam's table with a pack: an Area holding the jetty (1) and the wreck (2); the party at the jetty. */
  async function packTable() {
    const t = await table();
    const AREA = { id: 'drowned-harbour', name: 'The Drowned Harbour', type: 'area', playerView: { text: 'Black water.' }, gm: { sections: [{ heading: 'What everyone knows', text: 'Nobody crosses at slack water.' }, { heading: 'The eel-mother', text: 'She sleeps under the third pile.' }] } };
    const JETTY = { id: 'the-jetty', name: 'The Jetty', key: '1', type: 'location', parentId: 'drowned-harbour', playerView: { text: 'Black piles and a slick deck.' } };
    world.tables.packs.push({ id: 'pack-reed', owner_user_id: t.gm, campaign_id: null, name: 'The Reed Marches', kind: 'adventure', version: '1', format_version: 4, source: '', notes: '', extra_meta: {} });
    world.tables.campaign_packs.push({ id: 'cp-reed', campaign_id: t.campaign, pack_id: 'pack-reed', pack_name: 'The Reed Marches', option_choices: {}, priority: 1 });
    for (const data of [AREA, JETTY]) world.tables.library_entries.push({ id: `entry-${data.id}`, pack_id: 'pack-reed', kind: 'location', pack_entry_id: data.id, name: data.name, data });
    world.signInAs(t.gm);
    const registry = createAppRegistry();
    const moved = await runCommand(registry, world.db, t.users.gm, setPlace, { campaignId: t.campaign, group: 1, name: '', packEntry: { packId: 'pack-reed', packEntryId: JETTY.id, name: JETTY.name, data: JETTY } });
    expect(moved.ok).toBe(true);
    return { ...t, registry };
  }

  // Purpose (ppf-6, ppf-1, sf-10): once the jetty is shown and the GM has shared one section of the Area, the page
  // holds the Location's card ("1. The Jetty" under the trail, in place of today's place line) with Knowledge
  // (sl-11) under its name, which opens the section's words; no Area card while no other Location is known
  // (fx3-5, 77-B1: its heading alone only repeated the map's title); nothing of the section not shared is anywhere.
  it("shows the Location's card with Knowledge, no empty Area card, and nothing of what was not shared", async () => {
    const t = await packTable();
    const visit = (await loadGroupPlaces(world.db, t.campaign, (world.tables.expeditions[0] as { id: string }).id))!.get(1)!;
    expect((await runCommand(t.registry, world.db, t.users.gm, showPiece, { campaignId: t.campaign, row: visit, piece: visit.pieces[0]! })).ok).toBe(true);
    const { setKnowledgeShare } = await import('../modules/expedition/placeKnowledge.ts');
    expect((await runCommand(t.registry, world.db, t.users.gm, setKnowledgeShare, { campaignId: t.campaign, group: 1, packId: 'pack-reed', entryId: 'drowned-harbour', sectionAt: 0, share: true })).ok).toBe(true);
    const { container } = open(t, 'sam');
    // Once loaded (the loading bars give way to the page), the card's area holds the Location's card.
    const location = await screen.findByRole('region', { name: 'Where you are: 1. The Jetty' });
    expect(area(container, 'card').contains(location)).toBe(true);
    expect(within(location).getByRole('navigation', { name: 'Where this is' }).textContent).toBe('The Drowned Harbour');
    expect(within(location).getByText('Black piles and a slick deck.')).toBeTruthy();
    expect(container.querySelector('.place-line')).toBeNull();
    const known = await within(location).findByRole('button', { name: 'Knowledge' });
    expect(container.querySelector('.players-area')).toBeNull();
    expect(container.textContent).not.toContain('eel-mother');
    await userEvent.setup().click(known);
    expect(await screen.findByRole('dialog')).toBeTruthy();
    expect(document.body.textContent).not.toContain('eel-mother');
  });

  // Purpose (ppf-4; p4s-1): a Location of the Area the group was shown before stands on the Area card by number, its
  // first shown piece on the line under it; a piece of it never shown is nowhere on the page.
  it("lists a known Location with its first shown piece, and nothing of it not shown", async () => {
    const t = await packTable();
    const WRECK = { id: 'the-wreck', name: 'The Wreck', key: '2', type: 'location', parentId: 'drowned-harbour', playerView: { text: 'A cog on her side on the bar.', aspects: [{ lead: 'Ribs', text: 'A tarred box under her ribs.' }] } };
    world.tables.library_entries.push({ id: 'entry-the-wreck', pack_id: 'pack-reed', kind: 'location', pack_entry_id: WRECK.id, name: WRECK.name, data: WRECK });
    const trip = (world.tables.expeditions[0] as { id: string }).id;
    const JETTY = world.tables.library_entries.find((e) => e.pack_entry_id === 'the-jetty')!.data as { id: string; name: string };
    for (const data of [WRECK, JETTY]) {
      world.signInAs(t.gm);
      expect((await runCommand(t.registry, world.db, t.users.gm, setPlace, { campaignId: t.campaign, group: 1, name: '', packEntry: { packId: 'pack-reed', packEntryId: data.id, name: data.name, data } })).ok).toBe(true);
      const row = (await loadGroupPlaces(world.db, t.campaign, trip))!.get(1)!;
      if (!row.pieces[0]!.shown) expect((await runCommand(t.registry, world.db, t.users.gm, showPiece, { campaignId: t.campaign, row, piece: row.pieces[0]! })).ok).toBe(true);
    }
    const { container } = open(t, 'sam');
    await screen.findByRole('region', { name: 'Where you are: 1. The Jetty' });
    const row = await within(area(container, 'card')).findByRole('button', { name: /^2\. The Wreck/ });
    expect(row.querySelector('.list-row__sub')?.textContent).toBe('A cog on her side on the bar.');
    expect(container.textContent).not.toContain('tarred box');
  });
});

describe("Rest on the turn tile (SC6; sl-2; page 81, 81-1 R)", () => {
  const facts = (state: 'due' | 'quiet'): Fact[] => [
    { id: 'rest', label: 'Rest', value: state === 'due' ? 'Rest due' : 'In 2 turns', sub: null, state, warn: false } as Fact,
    { id: 'check', label: 'Encounter check', value: 'Every 2 turns', sub: null, state: 'quiet', warn: false } as Fact,
  ];
  const view = (state: 'due' | 'quiet') => ({ time: { label: 'Dungeon', figure: 'Turn 16' }, facts: facts(state), onOpen: vi.fn(), claim: vi.fn(), restDue: state === 'due' });
  /** The Scene's Rest button as `restButton(group, true)` draws it: the tent beside the word. */
  const restButton = (onTap: () => void) => (
    <button type="button" onClick={onTap}>
      <svg aria-hidden="true" />
      <span>Rest</span>
    </button>
  );

  // Purpose (81-1 R; 06 rule 12): while rest is due, the turn tile says "Rest due now" after the warning sign and has
  // the Rest button with the tent; a tap on it calls the rest.
  it('shows "Rest due now" and Rest while rest is due, and the tap calls it', async () => {
    const rest = vi.fn();
    const { container } = render(<PlayersSceneFacts view={view('due')} rest={restButton(rest)} />);
    const tile = container.querySelector<HTMLElement>('.players-facts__time')!;
    expect(tile.textContent).toContain('Rest due now');
    expect(tile.querySelector('.players-facts__warn .warning-sign')).toBeTruthy();
    const button = within(tile).getByRole('button', { name: 'Rest' });
    expect(button.querySelector('svg')).toBeTruthy();
    await userEvent.setup().click(button);
    expect(rest).toHaveBeenCalledTimes(1);
    // The other lines stay as la-7 draws them.
    expect(tile.textContent).toContain('Encounter check');
  });

  // Purpose (#1133 B, S2; Francis, 2026-12-17: "keep, needs [die icon]"): the Encounter check's line draws its die
  // before "x in y"; the Rest line, with no chance in it, draws none.
  it('draws the die before the Encounter check’s chance', () => {
    const withChance: Fact[] = [
      { id: 'rest', label: 'Rest', value: 'In 2 turns', sub: null, state: 'quiet', warn: false } as Fact,
      { id: 'check', label: 'Encounter check', value: 'On every move', sub: '1 in 6', state: 'quiet', warn: false } as Fact,
    ];
    const { container } = render(<PlayersSceneFacts view={{ ...view('quiet'), facts: withChance }} rest={restButton(vi.fn())} />);
    const lines = [...container.querySelectorAll<HTMLElement>('.players-facts__line')];
    const check = lines.find((l) => l.textContent?.startsWith('Encounter check'))!;
    expect(check.textContent).toContain('On every move, 1 in 6');
    expect(check.querySelector('.die-glyph--d6')).toBeTruthy();
    expect(lines.find((l) => l.textContent?.startsWith('Rest'))!.querySelector('.die-glyph')).toBeNull();
  });

  // Purpose (sl-2): with no rest due there is no Rest button, and the Rest line reads as la-7 draws it.
  it('has no Rest button while rest is not due', () => {
    const { container } = render(<PlayersSceneFacts view={view('quiet')} rest={restButton(vi.fn())} />);
    const tile = container.querySelector<HTMLElement>('.players-facts__time')!;
    expect(within(tile).queryByRole('button', { name: 'Rest' })).toBeNull();
    expect(tile.textContent).not.toContain('Rest due now');
    expect(tile.textContent).toContain('In 2 turns');
  });
});

describe("the players' map (P5; mc-37, dp-3; 01-08, 01-08c, PL1, PL2)", () => {
  // Purpose: a map the GM hasn't shared never reaches the page: no frame at all once the place is shown (dp-3), and the
  // map's title nowhere.
  it('draws no map while its eye is closed', async () => {
    const t = await table();
    await t.addMap(false);
    await t.showFirst();
    const { container } = open(t, 'sam');
    await screen.findByRole('heading', { name: PLACE });
    await waitFor(() => expect(area(container, 'map').childElementCount).toBe(0));
    expect(container.textContent).not.toContain('a plan');
  });

  // Purpose: once shared, the map stands in its area, its picture the GM's copy, fitted whole with no locate tool (a map
  // carries no positions yet).
  it('draws the shared map in its area', async () => {
    const t = await table();
    await t.addMap(true);
    await t.showFirst();
    const { container } = open(t, 'sam');
    await screen.findByRole('heading', { name: PLACE });
    const map = await within(area(container, 'map')).findByRole('region', { name: 'The map' });
    await waitFor(() => expect(map.querySelector('img')?.getAttribute('src')).toContain('asset-moth-plan'));
    expect(within(map).queryByRole('button', { name: 'Where we are' })).toBeNull();
  });

  // Purpose: before anything is shown, a shared map isn't sent (the read waits for a place shown); after a move to a
  // place not shown yet, the last shown place's map stays (mc-39b's rule), so it doesn't go at each move.
  it('is not sent before anything is shown, and stays through a move to a place not shown', async () => {
    const t = await table();
    await t.addMap(true);
    let page = open(t, 'sam');
    await screen.findByRole('heading', { name: 'Somewhere new' });
    await waitFor(() => expect(area(page.container, 'map').childElementCount).toBe(0));
    cleanup();
    await t.showFirst();
    await t.moveOn();
    page = open(t, 'sam');
    await screen.findByRole('heading', { name: 'Somewhere new' });
    expect(await within(area(page.container, 'map')).findByRole('region', { name: 'The map' })).toBeTruthy();
  });

  // Purpose (PL9): when the map can't be read, the page says so with Try again, never an empty page on a guess; Try again
  // reads again, and the map comes once the read works. Since perf P2 the map comes in the Scene's one read
  // (scene_for_players), so a first read that fails says so in the page's place, as any part of that read would.
  it('says a failed read with Try again, and the map comes once it works', async () => {
    const t = await table();
    await t.addMap(true);
    await t.showFirst();
    const real = world.db.rpc.bind(world.db);
    let failing = true;
    const spy = vi.spyOn(world.db, 'rpc').mockImplementation(((name: string, args: Record<string, unknown>) => {
      if (name !== 'map_for_players' || !failing) return real(name as never, args as never);
      const failed = Promise.resolve({ data: null, error: { message: 'Failed to fetch' } });
      return Object.assign(failed, { setHeader: () => failed });
    }) as never);
    const { container } = open(t, 'sam');
    expect(await screen.findByText("Couldn't load the party's groups. Check your connection and try again.")).toBeTruthy();
    failing = false;
    await userEvent.click(screen.getByRole('button', { name: 'Try again' }));
    await screen.findByRole('heading', { name: PLACE });
    expect(await within(area(container, 'map')).findByRole('region', { name: 'The map' })).toBeTruthy();
    expect(screen.queryByText("Couldn't load the party's groups. Check your connection and try again.")).toBeNull();
    spy.mockRestore();
  });
});
