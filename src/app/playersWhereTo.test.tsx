// @vitest-environment jsdom
// A player's Where to? on the Scene (plan dec-9-the-players-scene, row P2, with what P13 and P14 ask of it; mc-28b,
// mc-36, d5-1, d5-2; page 18, PL1, PL2, PL4c, PL9). Against the stand-in database, with an invented harbour.
// What it checks, in plain words:
//   * before anything of the place is shown: "Where to?" says there is nothing to choose from yet, and no way, no far
//     end's name and no hidden way is on the page (hard rule 5);
//   * once the GM shows a piece: a row a destination, its ways as buttons with their times; a far end the group hasn't
//     been shown reads "Unexplored", its way under it ("Walking."); the GM's hidden way is nowhere;
//   * with map numbers and Areas (sf-9; WT1 B): "2. The wreck", "4. Unexplored", the harbour's rows under its players'
//     name and a way into an Area the group hasn't been to under "Elsewhere", with no number and no name;
//   * a tap on a way's button opens a pop-up that says the GM moves the party, and writes nothing;
//   * a shown place the read gives no ways for has no "Where to?" at all (d5-1);
//   * the GM's Scene has no players' Where to?;
//   * the read's states: still bars while it is out; a failed first read says so with Try again; a failed refresh
//     keeps the last list and says at what turn it was read (PL9);
//   * the "End expedition" row, given a way out: last, and its tap only says the GM ends the expedition (d5-2).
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
import { PlayersWhereTo, usePlayersWaysOn, type WaysRead } from './PlayersWhereTo.tsx';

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
 * The GM and Sam, whose character Wren is on an expedition. The pack links the jetty to the wreck (rowing, swimming), to
 * the customs shed (walking) and, by a hidden way, to the sea cave. The group has been to the wreck and was shown a
 * piece of it; now it is at the jetty, nothing of it shown yet. `routes: false`: a pack with no links at all.
 */
async function harbour({ routes = true, areas = false } = {}) {
  const gm = world.addPerson('priya@lantern.example', 'Priya');
  const sam = world.addPerson('sam@lantern.example', 'Sam');
  const campaign = world.addCampaign('The Ash Barrows', gm);
  const wren = world.addCharacter(campaign, 'Wren', { ownerId: sam });
  world.addMember(campaign, sam, 'player', wren);
  const users = { gm: { id: gm, roles: { [campaign]: 'gm' } } as CurrentUser, sam: { id: sam, roles: { [campaign]: 'player' } } as CurrentUser };
  world.tables.packs.push({ id: PACK, owner_user_id: gm, campaign_id: null, name: 'Harbour', version: '0.1', kind: 'adventure', format_version: 4, source: '', notes: '', updated_at: '2026-11-20T12:00:00Z', extra_meta: {} });
  world.tables.campaign_packs.push({ id: 'link-harbour', campaign_id: campaign, pack_id: PACK, pack_name: 'Harbour', option_choices: {}, overrides: {}, priority: 1 });
  // areas: the harbour is an Area with a players' name, its places numbered; the landing on the shingle, another Area
  // nobody has been to, is reached by rowing (sf-9; WT1 B). A version 4 pack (lb-18): the Areas typed "area" and their
  // places "location", so the read names the Area on a visit alone by its pack's version
  // (20261202100000_place_words_357_stored_types.sql; an older pack's `site` is fakeDbWaysOnRead.test.ts's).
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
  return { gm, sam, campaign, users, showFirst };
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

const leftColumn = async (container: HTMLElement) => {
  await waitFor(() => expect(container.querySelector('.players-page__column[data-column="left"]')).toBeTruthy());
  return container.querySelector<HTMLElement>('.players-page__column[data-column="left"]')!;
};

describe("a player's Where to? on the Scene (P2)", () => {
  // Purpose (P14, hard rule 5; mc-28b; PL2): before anything of the place is shown, Where to? says there is nothing to
  // choose from yet, and nothing of a way reaches the page: no way, no far end's name, no hidden way.
  it('says there is nothing to choose from yet before anything is shown, and shows no way', async () => {
    const t = await harbour();
    const { container } = open(t, 'sam');
    const left = await leftColumn(container);
    await waitFor(() => expect(within(left).getByText('None to choose from yet. They show here once your GM has shown you something of this place.')).toBeTruthy());
    expect(within(left).getByRole('heading', { name: 'Where to?' })).toBeTruthy();
    expect(container.textContent).not.toMatch(/Rowing|Swimming|Walking|Clambering|wreck|customs|sea cave/i);
  });

  // Purpose (mc-28, mc-28a, mc-36; PL1; P14; sf-9, N3): once a piece is shown, a row a destination with its ways and
  // times; the far end not shown reads "Unexplored", its way under it, and is not named; the hidden way is nowhere.
  it('lists a row a destination once a piece is shown, never the hidden way', async () => {
    const t = await harbour();
    await t.showFirst();
    const { container } = open(t, 'sam');
    const left = await leftColumn(container);
    const where = await waitFor(() => within(left).getByRole('region', { name: 'Where to?' }));
    const wreck = within(where).getByRole('group', { name: 'The wreck' });
    expect(within(wreck).getByRole('button', { name: 'Rowing, 1 turn, to The wreck' })).toBeTruthy();
    expect(within(wreck).getByRole('button', { name: 'Swimming, 3 turns, to The wreck' })).toBeTruthy();
    const unexplored = within(where).getByRole('group', { name: 'Unexplored' });
    expect(within(unexplored).getByText('Walking.')).toBeTruthy();
    expect(within(unexplored).getByRole('button', { name: 'Walking, 2 turns, to Unexplored' })).toBeTruthy();
    expect(container.textContent).not.toMatch(/customs|sea cave|Clambering|7 turns|Not yet explored/i);
    // One Area, or none: no heading over the rows (WT1 C).
    expect(within(where).queryAllByRole('heading', { level: 4 })).toEqual([]);
  });

  // Purpose (sf-9, F22, ⚑ 6, ⚑ 8, sf-19; WT1 B; hard rule 5): every row with its map number in number order; the
  // harbour's rows under its players' name, a way into an Area the group has never been to under "Elsewhere" with no
  // number; no name of a place not explored, and not the other Area's, reaches the page.
  it('numbers the rows and heads them by Area, Elsewhere with no number', async () => {
    const t = await harbour({ areas: true });
    await t.showFirst();
    const { container } = open(t, 'sam');
    const left = await leftColumn(container);
    const where = await waitFor(() => within(left).getByRole('region', { name: 'Where to?' }));
    await waitFor(() => expect(within(where).getAllByRole('heading', { level: 4 }).map((h) => h.textContent)).toEqual(['The Drowned Harbour', 'Elsewhere']));
    const order = [...where.querySelectorAll('.move-sheet__area, .destination-row')].map((el) => (el.classList.contains('move-sheet__area') ? `# ${el.textContent}` : el.getAttribute('aria-label')));
    expect(order).toEqual(['# The Drowned Harbour', '2. The wreck', '4. Unexplored', '# Elsewhere', 'Unexplored']);
    expect(within(within(where).getByRole('group', { name: '4. Unexplored' })).getByText('Walking.')).toBeTruthy();
    expect(within(where).getByRole('button', { name: 'Rowing, 4 turns, to Unexplored' })).toBeTruthy();
    expect(container.textContent).not.toMatch(/customs|sea cave|landing|Shingle|\b0\. /i);
  });

  // Purpose (pw-1; PL4c, redrawn by PU1 B, sf-15; hard rule 3): a tap on a way's button is never a dead end and never
  // a move: a pop-up titled with the way and the place says how long ("Takes"), that the GM moves the party, and ends
  // in "Got it"; nothing is written.
  it('opens a pop-up on a tap that says the GM moves the party, and writes nothing', async () => {
    const t = await harbour();
    await t.showFirst();
    const { container } = open(t, 'sam');
    const left = await leftColumn(container);
    const button = await waitFor(() => within(left).getByRole('button', { name: 'Rowing, 1 turn, to The wreck' }));
    const events = world.tables.events.length;
    fireEvent.click(button);
    const popup = screen.getByRole('dialog', { name: 'Rowing to The wreck' });
    expect(within(popup).getByText('Takes')).toBeTruthy();
    expect(within(popup).getByText('1 turn.')).toBeTruthy();
    expect(within(popup).getByRole('button', { name: 'Got it' })).toBeTruthy();
    expect(within(popup).getByText('Your GM moves the party. Say where you want to go.')).toBeTruthy();
    expect(world.tables.events.length).toBe(events);
  });

  // Purpose (d5-1): a place shown to the group with no ways to send leaves "Where to?" out, as Activities is left out.
  it('leaves Where to? out where the place is shown and the read gives no ways', async () => {
    const t = await harbour({ routes: false });
    await t.showFirst();
    const { container } = open(t, 'sam');
    const left = await leftColumn(container);
    await waitFor(() => expect(within(left).getByText('Black piles and a mooring ring.')).toBeTruthy());
    await act(async () => {
      await new Promise((r) => setTimeout(r, 20));
    });
    expect(within(left).queryByRole('heading', { name: 'Where to?' })).toBeNull();
  });

  // Purpose: the GM's Scene keeps its own Move on; the players' Where to? is never drawn there.
  it('is not on the GM’s Scene', async () => {
    const t = await harbour();
    await t.showFirst();
    const { container } = open(t, 'gm');
    await waitFor(() => expect(container.textContent).toMatch(/jetty/i));
    expect(container.querySelector('.where-to')).toBeNull();
  });
});

const WAYS: WayOn[] = [{ groupNumber: 1, routeId: 'r1', to: { placeId: 'p-wreck', name: 'The wreck' }, number: null, elsewhere: false, areaName: null, ways: [{ by: 'row', name: 'Rowing', value: 1, unit: 'turn' }] }];
const readOf = (over: Partial<WaysRead>): WaysRead => ({ ways: WAYS, failed: false, retry: () => undefined, ...over });

describe("a player's Where to?, its read's states (P13; PL9)", () => {
  // Purpose (PL9): while the first read is out, still bars stand under the heading, so nothing jumps.
  it('shows still bars while the first read is out', () => {
    render(<PlayersWhereTo read={readOf({ ways: null })} group={1} step="turn 13" />);
    expect(screen.getByRole('status', { name: 'Loading the ways' })).toBeTruthy();
  });

  // Purpose (PL9): a failed first read says so with Try again, which reads again; no way is guessed.
  it('says a failed first read with Try again', () => {
    const retry = vi.fn();
    render(<PlayersWhereTo read={readOf({ ways: null, failed: true, retry })} group={1} step="turn 13" />);
    expect(screen.getByText('The ways didn’t load.')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(retry).toHaveBeenCalledOnce();
  });

  // Purpose (PL9): a failed refresh keeps the last list and says at what turn it was read, though the turn has moved.
  it('keeps the last list after a failed refresh and says when it was read', () => {
    const { rerender } = render(<PlayersWhereTo read={readOf({})} group={1} step="turn 13" />);
    rerender(<PlayersWhereTo read={readOf({ failed: true })} group={1} step="turn 14" />);
    expect(screen.getByText('The ways didn’t refresh. These are as they were at turn 13.')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Rowing, 1 turn, to The wreck' })).toBeTruthy();
  });

  // Purpose (P8 #731 ⚑2): under the screen's Error line the failed refresh says nothing of its own; the list stays.
  it("leaves out the failed refresh's row under the screen's Error line, keeping the list", () => {
    const { rerender } = render(<PlayersWhereTo read={readOf({})} group={1} step="turn 13" lineAbove />);
    rerender(<PlayersWhereTo read={readOf({ failed: true })} group={1} step="turn 14" lineAbove />);
    expect(screen.queryByText(/didn’t refresh/)).toBeNull();
    expect(screen.queryByRole('button', { name: 'Try again' })).toBeNull();
    expect(screen.getByRole('button', { name: 'Rowing, 1 turn, to The wreck' })).toBeTruthy();
  });

  // Purpose (P8 #731 ⚑2): under the screen's Error line a failed first read shows nothing: the line stands alone.
  it("shows nothing for a failed first read under the screen's Error line", () => {
    const { container } = render(<PlayersWhereTo read={readOf({ ways: null, failed: true })} group={1} step="turn 13" lineAbove />);
    expect(container.textContent).toBe('');
  });

  // Purpose (d5-2, p2p-flag4): at a way out the last row is "End expedition"; a tap ends nothing and says the GM ends
  // the expedition; with no ways the heading and that row still show.
  it('ends with End expedition at a way out, whose tap only says the GM ends it', () => {
    const { container } = render(<PlayersWhereTo read={readOf({ ways: [] })} group={1} step={null} wayOut />);
    expect(screen.getByRole('heading', { name: 'Where to?' })).toBeTruthy();
    const rows = container.querySelectorAll('.move-sheet__rows > *');
    expect(rows[rows.length - 1]!.textContent).toBe('End expedition');
    fireEvent.click(screen.getByRole('button', { name: /End expedition/ }));
    const popup = screen.getByRole('dialog', { name: 'End expedition' });
    expect(within(popup).getByText('Your GM ends the expedition.')).toBeTruthy();
  });

  // Purpose (P8 #731 ⚑2): on a player's own Scene, whose ways come from the campaign store, a store read with no answer
  // puts the failed row up on its own, and none while the host's Error line shows over the Scene.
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
    expect(await screen.findByRole('button', { name: /^Rowing, 1 turn/ })).toBeTruthy();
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
