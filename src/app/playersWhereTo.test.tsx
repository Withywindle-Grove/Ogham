// @vitest-environment jsdom
// The players' Move on on the Scene (sl-1, sl-3; docs/specs/scene-loop.md SC2, #914; page 81, 81-1 head, 81-2, 81-3 A,
// 81-3 B, 81-P1 head, 81-P2), which replaces the players' "Where to?" list (plan dec-9-the-players-scene, row P2, whose
// read it keeps: mc-28b, mc-36, PL9). Against the stand-in database, with an invented harbour.
// What it checks, in plain words:
//   * Move on stands at the place's head, and no "Where to?" list is left on the players' Scene;
//   * before anything of the place is shown, Move on still opens, and says there is no way on that the player knows of;
//     no way, no far end's name and no hidden way is on the page (hard rule 5);
//   * once the GM shows a piece: the sheet "From <here>, where to?" lists a row a destination, its ways as buttons
//     with their times; a far end not shown reads "Unexplored", its way under it; the hidden way is nowhere;
//   * with map numbers and Areas: the rows numbered and headed by Area, "Elsewhere" with no number or name;
//   * the caller's tap asks the GM (a moveOn request), with no toast (page 92 part 2);
//   * another player's tap names the caller and sends nothing; with no caller, "The GM chooses a caller" and nothing;
//   * in the GM's view as a player, a tap sends nothing;
//   * the GM's Scene has no players' Move on;
//   * the read's states inside the sheet: still bars; a failed first read with Try again; a failed refresh keeps the
//     list; under the screen's Error line the failed rows are left out.
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { runCommand, type CurrentUser } from '../core/commands.ts';
import type { Db } from '../core/supabase.ts';
import { loadGroupPlaces, setPlace, showPiece } from '../modules/expedition/placePlay.ts';
import type { WayOn } from '../modules/library/waysOn.ts';
import { createFakeDb, type FakeWorld } from '../testing/fakeDb.ts';
import { ToastHost } from '../ui/ToastHost.tsx';
import { createAppRegistry } from './commandRegistry.ts';
import { PartyGroups } from './PartyGroups.tsx';
import { PlayersMoveOn, usePlayersWaysOn, type WaysRead } from './PlayersWhereTo.tsx';

vi.mock('./services.ts', async () => {
  const { createAppRegistry: registryOf } = await import('./commandRegistry.ts');
  return { db: null, missingSettings: [], registry: registryOf() };
});

let world: FakeWorld;
beforeEach(() => {
  world = createFakeDb();
});
afterEach(() => cleanup());

const PACK = 'pack-harbour';
const JETTY = { id: 'the-jetty', name: 'The jetty', type: 'location', playerView: { text: 'Black piles and a mooring ring.' } };
const WRECK = { id: 'the-wreck', name: 'The wreck', type: 'location', playerView: { text: 'A cog on her side on the bar.' } };
const SHED = { id: 'customs-shed', name: 'The customs shed', type: 'location' };
const CAVE = { id: 'sea-cave', name: 'The sea cave', type: 'location' };

/**
 * The GM, Sam (whose character is Wren Ashby) and Kit (whose character is Ash Morrow), on an expedition. The pack links
 * the jetty to the wreck (rowing, swimming), to the customs shed (walking) and, by a hidden way, to the sea cave. The
 * group has been to the wreck and was shown a piece of it; now it is at the jetty, nothing of it shown yet. `caller`:
 * whose character is the caller, or none. `routes: false`: a pack with no links at all.
 */
async function harbour({ routes = true, areas = false, caller = 'wren' as 'wren' | 'ash' | null } = {}) {
  const gm = world.addPerson('priya@lantern.example', 'Priya');
  const sam = world.addPerson('sam@lantern.example', 'Sam');
  const kit = world.addPerson('kit@lantern.example', 'Kit');
  const campaign = world.addCampaign('The Ash Barrows', gm);
  const wren = world.addCharacter(campaign, 'Wren Ashby', { ownerId: sam });
  const ash = world.addCharacter(campaign, 'Ash Morrow', { ownerId: kit });
  world.addMember(campaign, sam, 'player', wren);
  world.addMember(campaign, kit, 'player', ash);
  world.tables.campaigns.find((c) => c.id === campaign)!.settings = caller ? { caller: caller === 'wren' ? wren : ash } : {};
  const users = { gm: { id: gm, roles: { [campaign]: 'gm' } } as CurrentUser, sam: { id: sam, roles: { [campaign]: 'player' } } as CurrentUser };
  world.tables.packs.push({ id: PACK, owner_user_id: gm, campaign_id: null, name: 'Harbour', version: '0.1', kind: 'adventure', format_version: 4, source: '', notes: '', updated_at: '2026-11-20T12:00:00Z', extra_meta: {} });
  world.tables.campaign_packs.push({ id: 'link-harbour', campaign_id: campaign, pack_id: PACK, pack_name: 'Harbour', option_choices: {}, overrides: {}, priority: 1 });
  // areas: the harbour is an Area with a players' name, its places numbered; the landing on the shingle, another Area
  // nobody has been to, is reached by rowing (sf-9; WT1 B). A version 4 pack (lb-18).
  const inHarbour = (data: Record<string, unknown>, key: string) => (areas ? { ...data, key, parentId: 'harbour' } : data);
  const places: Record<string, unknown>[] = [inHarbour(JETTY, '1'), inHarbour(WRECK, '2'), inHarbour(SHED, '4'), inHarbour(CAVE, '5')];
  if (areas) {
    places.push({ id: 'harbour', name: 'The Drowned Harbour', type: 'area', playerView: { name: 'The Drowned Harbour' } });
    places.push({ id: 'shingle', name: 'The Shingle Beach', type: 'area', playerView: { name: 'The Shingle Beach' } });
    places.push({ id: 'the-landing', name: 'The landing', type: 'location', key: '0', parentId: 'shingle' });
  }
  for (const data of places) world.tables.library_entries.push({ id: `entry-${String(data.id)}`, pack_id: PACK, kind: 'location', pack_entry_id: String(data.id), name: String(data.name), data });
  const route = (id: string, to: string, travel: unknown, hidden = false) =>
    world.tables.library_entries.push({ id: `entry-${id}`, pack_id: PACK, kind: 'route', pack_entry_id: id, name: id, data: { id, from: 'the-jetty', to, travel, hidden } });
  if (routes) {
    route('to-wreck', 'the-wreck', [{ by: 'row', name: 'Rowing', value: 1, unit: 'turn' }, { by: 'swim', name: 'Swimming', value: 3, unit: 'turn' }]);
    route('to-shed', 'customs-shed', [{ by: 'walk', name: 'Walking', value: 2, unit: 'turn' }]);
    route('to-cave', 'sea-cave', [{ by: 'climb', name: 'Clambering', value: 7, unit: 'turn' }], true);
    if (areas) route('to-landing', 'the-landing', [{ by: 'row', name: 'Rowing', value: 4, unit: 'turn' }]);
  }
  world.signInAs(gm);
  const started = (await world.db.rpc('start_expedition' as never, { campaign, mode_id: 'dungeon' } as never)) as unknown as { data: { id: string } | null };
  const registry = createAppRegistry();
  const rowNow = async () => (await loadGroupPlaces(world.db, campaign, started.data!.id))!.get(1)!;
  const goTo = (data: typeof JETTY) => runCommand(registry, world.db, users.gm, setPlace, { campaignId: campaign, group: 1, name: '', packEntry: { packId: PACK, packEntryId: data.id, name: data.name, data } });
  /** The GM taps the first piece's eye of where the group is. */
  const showFirst = async () => {
    world.signInAs(gm);
    const row = await rowNow();
    expect((await runCommand(registry, world.db, users.gm, showPiece, { campaignId: campaign, row, piece: row.pieces[0]! })).ok).toBe(true);
  };
  await goTo(WRECK);
  await showFirst();
  await goTo(JETTY);
  return { gm, sam, campaign, users, showFirst, wren };
}

function open(t: Awaited<ReturnType<typeof harbour>>, who: 'gm' | 'sam') {
  world.signInAs(t[who]);
  const campaign = { id: t.campaign, name: 'The Ash Barrows', role: who === 'gm' ? ('gm' as const) : ('player' as const), line: null };
  return render(
    <ToastHost>
      <PartyGroups db={world.db} user={t.users[who]} campaign={campaign} />
    </ToastHost>,
  );
}

/** A pop-up's name: its title under the line over it, "Move on". */
const named = (title: string) => `Move on: ${title}`;

/** Taps Move on on the player's Scene and gives the sheet titled `heading`. */
async function sheet(heading: string | RegExp) {
  fireEvent.click(await screen.findByRole('button', { name: 'Move on' }));
  return screen.findByRole('dialog', { name: typeof heading === 'string' ? named(heading) : heading });
}

const moveOnAsks = () => world.tables.requests.filter((r) => (r as { kind?: string }).kind === 'moveOn');

describe("a player's Move on on the Scene (SC2)", () => {
  // Purpose (SB14, 97-P1; sl-3): Move on stands in the page's bottom row as the accent tile, no longer in the place's
  // head, and the old "Where to?" list is gone.
  it('is the accent tile of the bottom row, with no Where to? list on the Scene', async () => {
    const t = await harbour();
    await t.showFirst();
    const { container } = open(t, 'sam');
    const button = await screen.findByRole('button', { name: 'Move on' });
    expect(button.closest('[data-area="bottom"]')).toBeTruthy();
    expect(button.classList.contains('raised-tile--accent')).toBe(true);
    expect(container.querySelector('.where-to')).toBeNull();
    expect(screen.queryByRole('region', { name: 'Where to?' })).toBeNull();
  });

  // Purpose (SC2, mc-50; hard rule 5, mc-28b): before anything of the place is shown, Move on still opens and says
  // there is no way on that the player knows of; nothing of a way reaches the page.
  it('opens before anything is shown and says there is no way on, showing no way', async () => {
    const t = await harbour();
    const { container } = open(t, 'sam');
    const where = await sheet('From The jetty, where to?');
    await waitFor(() => expect(within(where).getByText('No way on from here that you know of.')).toBeTruthy());
    expect(document.body.textContent).not.toMatch(/Rowing|Swimming|Walking|Clambering|wreck|customs|sea cave/i);
    expect(container.querySelector('.where-to')).toBeNull();
  });

  // Purpose (mc-28, mc-28a, mc-36; 81-2; sf-9): once a piece is shown, the sheet titled from here lists a row a
  // destination with its ways and times; the far end not shown reads "Unexplored", its way under it, and is not named;
  // the hidden way is nowhere; no GM rows ("Somewhere else", "End expedition").
  it('lists a row a destination once a piece is shown, never the hidden way', async () => {
    const t = await harbour();
    await t.showFirst();
    open(t, 'sam');
    const where = await sheet('From The jetty, where to?');
    const wreck = await within(where).findByRole('group', { name: 'The wreck' });
    expect(within(wreck).getByRole('button', { name: 'Rowing, 1 turn, to The wreck' })).toBeTruthy();
    expect(within(wreck).getByRole('button', { name: 'Swimming, 3 turns, to The wreck' })).toBeTruthy();
    const unexplored = within(where).getByRole('group', { name: 'Unexplored' });
    // #1133 B, S1: no "Walking." line under it; its button says the way.
    expect(within(unexplored).queryByText('Walking.')).toBeNull();
    expect(within(unexplored).getByRole('button', { name: /^Walking, / })).toBeTruthy();
    expect(document.body.textContent).not.toMatch(/customs|sea cave|Clambering|7 turns|Somewhere else|End expedition/i);
    // One Area, or none: no heading over the rows (WT1 C).
    expect(within(where).queryAllByRole('heading', { level: 3 })).toEqual([]);
  });

  // Purpose (sf-9, F22, sf-19; WT1 B; hard rule 5): the rows numbered in number order, the harbour's under its players'
  // name, a way into an Area never visited under "Elsewhere" with no number; no unexplored name reaches the page.
  it('numbers the rows and heads them by Area, Elsewhere with no number', async () => {
    const t = await harbour({ areas: true });
    await t.showFirst();
    open(t, 'sam');
    const where = await sheet(/^Move on: From .*jetty, where to\?$/);
    await waitFor(() => expect(within(where).getAllByRole('heading', { level: 3 }).map((h) => h.textContent)).toEqual(['The Drowned Harbour', 'Elsewhere']));
    const order = [...where.querySelectorAll('.move-sheet__area, .destination-row')].map((el) => (el.classList.contains('move-sheet__area') ? `# ${el.textContent}` : el.getAttribute('aria-label')));
    expect(order).toEqual(['# The Drowned Harbour', '2. The wreck', '4. Unexplored', '# Elsewhere', 'Unexplored']);
    expect(within(where).getByRole('button', { name: 'Rowing, 4 turns, to Unexplored' })).toBeTruthy();
    expect(document.body.textContent).not.toMatch(/customs|sea cave|landing|Shingle|\b0\. /i);
  });

  // Purpose (SC2, SC1; 81-3 A; hard rule 3; page 92 part 2, 92-T): the caller's tap on a way moves nothing but asks
  // the GM: one moveOn request with the place and the way, the sheet closes, and no toast says it (the player's "Sent
  // to the GM" card shows the ask, with Cancel; the log's Undo of request.send is checked by its row case in
  // src/testing/answeredRows/requestsEncountersChecks.ts).
  it("sends the caller's ask with no toast", async () => {
    const t = await harbour();
    await t.showFirst();
    open(t, 'sam');
    const where = await sheet('From The jetty, where to?');
    fireEvent.click(await within(where).findByRole('button', { name: 'Rowing, 1 turn, to The wreck' }));
    await waitFor(() => expect(moveOnAsks()).toHaveLength(1));
    expect(screen.queryByRole('dialog', { name: named('From The jetty, where to?') })).toBeNull();
    const asks = moveOnAsks();
    expect(asks[0]).toMatchObject({ actor_id: t.wren, text: 'The wreck', status: 'waiting', direction: 'playerAsks' });
    expect((asks[0] as { prompt: { word: string; time: string } }).prompt).toMatchObject({ word: 'Rowing', time: '1 turn' });
    expect(screen.queryByText('Asked the GM: The wreck')).toBeNull();
    expect(document.querySelector('.toast')).toBeNull();
  });

  // Purpose (SC2; 81-3 B): another player's tap names the caller, says the caller's tap asks the GM, and sends nothing.
  it("names the caller on another player's tap, and sends nothing", async () => {
    const t = await harbour({ caller: 'ash' });
    await t.showFirst();
    open(t, 'sam');
    const where = await sheet('From The jetty, where to?');
    fireEvent.click(await within(where).findByRole('button', { name: 'Rowing, 1 turn, to The wreck' }));
    const popup = await screen.findByRole('dialog', { name: named('Ash Morrow moves the party') });
    expect(within(popup).getByText('Ash is the caller. Ash’s tap tells the GM where the party wants to go.')).toBeTruthy();
    expect(moveOnAsks()).toEqual([]);
  });

  // Purpose (SC2; sb-1): with no caller, a tap says the GM chooses one, and sends nothing.
  it('says the GM chooses a caller when there is none, and sends nothing', async () => {
    const t = await harbour({ caller: null });
    await t.showFirst();
    open(t, 'sam');
    const where = await sheet('From The jetty, where to?');
    fireEvent.click(await within(where).findByRole('button', { name: 'Rowing, 1 turn, to The wreck' }));
    const popup = await screen.findByRole('dialog', { name: named('The GM chooses a caller') });
    expect(within(popup).getByText("The caller's tap tells the GM where the party wants to go. Ask your GM to choose one.")).toBeTruthy();
    expect(moveOnAsks()).toEqual([]);
  });

  // Purpose: the GM's Scene keeps the GM's own Move on; the players' Move on is never drawn there.
  it('is not on the GM’s Scene', async () => {
    const t = await harbour();
    await t.showFirst();
    const { container } = open(t, 'gm');
    await waitFor(() => expect(container.textContent).toMatch(/jetty/i));
    expect(container.querySelector('.players-move-on')).toBeNull();
  });
});

const WAYS: WayOn[] = [{ groupNumber: 1, routeId: 'r1', to: { placeId: 'p-wreck', name: 'The wreck' }, number: null, elsewhere: false, areaName: null, ways: [{ by: 'row', name: 'Rowing', value: 1, unit: 'turn' }] }];
const readOf = (over: Partial<WaysRead>): WaysRead => ({ ways: WAYS, failed: false, retry: () => undefined, ...over });
const ME = { id: 'user-sam', roles: { 'campaign-1': 'player' } } as unknown as CurrentUser;
const CALLER = { id: 'wren', name: 'Wren Ashby', ownerUserId: 'user-sam' };

/** Move on alone, with a stand-in database that fails the test if anything is sent; the sheet opened. */
function moveOn(read: WaysRead, { viewing = false, lineAbove = false } = {}) {
  const rpc = vi.fn(async () => ({ data: null, error: { message: 'nothing should be sent' } }));
  const db = { rpc, from: () => ({}) } as unknown as Db;
  const shown = render(
    <ToastHost>
      <PlayersMoveOn db={db} user={ME} campaignId="campaign-1" read={read} group={1} here="The jetty" caller={CALLER} viewing={viewing} lineAbove={lineAbove} />
    </ToastHost>,
  );
  fireEvent.click(screen.getByRole('button', { name: 'Move on' }));
  return { ...shown, rpc, rerenderWith: (next: WaysRead) => shown.rerender(<ToastHost><PlayersMoveOn db={db} user={ME} campaignId="campaign-1" read={next} group={1} here="The jetty" caller={CALLER} viewing={viewing} lineAbove={lineAbove} /></ToastHost>) };
}

describe("a player's Move on in the GM's view, and its read's states (SC2; PL9)", () => {
  // Purpose (SC2; ⚑ 17 of the GM's view): in the GM's view as a player, even the caller's tap sends nothing; a pop-up
  // says so.
  it("sends nothing from the GM's view as a player", () => {
    const { rpc } = moveOn(readOf({}), { viewing: true });
    fireEvent.click(screen.getByRole('button', { name: 'Rowing, 1 turn, to The wreck' }));
    const popup = screen.getByRole('dialog', { name: named('Only the caller asks') });
    expect(within(popup).getByText("The caller's own tap tells you where the party wants to go. In a player's view a tap sends nothing.")).toBeTruthy();
    expect(rpc).not.toHaveBeenCalled();
  });

  // Purpose (PL9): while the first read is out, still bars stand in the sheet, so nothing jumps.
  it('shows still bars while the first read is out', () => {
    moveOn(readOf({ ways: null }));
    expect(screen.getByRole('status', { name: 'Loading the ways' })).toBeTruthy();
  });

  // Purpose (PL9): a failed first read says so with Try again, which reads again; no way is guessed.
  it('says a failed first read with Try again', () => {
    const retry = vi.fn();
    moveOn(readOf({ ways: null, failed: true, retry }));
    expect(screen.getByText('The ways didn’t load.')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(retry).toHaveBeenCalledOnce();
  });

  // Purpose (PL9): a failed refresh keeps the last list and says so.
  it('keeps the last list after a failed refresh and says so', () => {
    const { rerenderWith } = moveOn(readOf({}));
    rerenderWith(readOf({ failed: true }));
    expect(screen.getByText(/The ways didn’t refresh/)).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Rowing, 1 turn, to The wreck' })).toBeTruthy();
  });

  // Purpose (P8 #731 ⚑2): under the screen's Error line the failed refresh says nothing of its own; the list stays.
  it("leaves out the failed refresh's row under the screen's Error line, keeping the list", () => {
    const { rerenderWith } = moveOn(readOf({}), { lineAbove: true });
    rerenderWith(readOf({ failed: true }));
    expect(screen.queryByText(/didn’t refresh/)).toBeNull();
    expect(screen.queryByRole('button', { name: 'Try again' })).toBeNull();
    expect(screen.getByRole('button', { name: 'Rowing, 1 turn, to The wreck' })).toBeTruthy();
  });

  // Purpose (P8 #731 ⚑2): on a player's own Scene, whose ways come from the campaign store, a store read with no answer
  // puts the failed row up in the sheet, and none while the host's Error line shows over the Scene.
  it.each([
    [false, 1],
    [true, 0],
  ])("with the host's Error line %s, shows %i failed row after a store read with no answer", async (errorLine, rows) => {
    const t = await harbour();
    await t.showFirst();
    world.signInAs(t.sam);
    const rpc = world.db.rpc.bind(world.db) as (name: string, args: unknown) => unknown;
    let fail = false;
    vi.spyOn(world.db, 'rpc').mockImplementation(((name: string, args: unknown) =>
      fail && name === 'scene_for_players' ? Promise.resolve({ data: null, error: { message: 'Failed to fetch' } }) : rpc(name, args)) as never);
    const campaign = { id: t.campaign, name: 'The Ash Barrows', role: 'player' as const, line: null };
    render(
      <ToastHost>
        <PartyGroups db={world.db} user={t.users.sam} campaign={campaign} errorLine={errorLine} />
      </ToastHost>,
    );
    const where = await sheet('From The jetty, where to?');
    expect(await within(where).findByRole('button', { name: /^Rowing, 1 turn/ })).toBeTruthy();
    fail = true;
    await act(async () => void window.dispatchEvent(new Event('focus')));
    await act(async () => new Promise((done) => setTimeout(done, 300)));
    if (rows === 1) expect(await screen.findByText(/didn’t refresh/)).toBeTruthy();
    else expect(screen.queryByText(/didn’t refresh/)).toBeNull();
    expect(screen.getByRole('button', { name: /^Rowing, 1 turn/ })).toBeTruthy();
    vi.restoreAllMocks();
  });

  // Purpose (PL9): the read keeps its last good list when a later read fails, and reads again on Try again.
  it('keeps the last good list when a read fails, and reads again on Try again', async () => {
    let fail = false;
    const rpc = vi.fn(async () => (fail ? { data: null, error: { message: 'offline' } } : { data: [{ group_number: 1, route_id: 'r1', to_place_id: 'p-wreck', to_name: 'The wreck', ways: [{ by: 'row', name: 'Rowing', value: 1, unit: 'turn' }] }], error: null }));
    const db = { rpc } as unknown as Db;
    let seen: WaysRead | null = null;
    function Probe() {
      seen = usePlayersWaysOn(db, 'campaign-1', true);
      return null;
    }
    render(<Probe />);
    await waitFor(() => expect(seen!.ways).toHaveLength(1));
    fail = true;
    act(() => seen!.retry());
    await waitFor(() => expect(seen!.failed).toBe(true));
    expect(seen!.ways).toHaveLength(1);
    expect(rpc).toHaveBeenCalledTimes(2);
  });
});
