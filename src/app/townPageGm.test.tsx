// @vitest-environment jsdom
// The GM's page of a town (#2246; docs/specs/town.md, TWN3; mockups M58, M59, M36, M115 and M117, approved 2026-12-27), in
// the whole app on the stand-in database. Invented places, people and words only (hard rule 2). In plain words:
//   * the town's page has Encounter, Places (this town has no map), Shops and Services, the book's words, and its people,
//     groups, rules and watch as full tiles; none of the Scene's Light, Move on, Region, Quest or Adventure tiles;
//   * a town with no services: the tile looks unavailable, can be tapped, and says so;
//   * the trail's list reads a place of the town: nobody moves, and its first open eye makes it in the campaign;
//   * the page opens again on the place last read;
//   * two tiles or more start minimized; the device keeps what was opened;
//   * a person's sheet has their name as its title and the eye of their row, the same eye as on the page;
//   * a place outside the town is read ahead: its eyes wait, and Relocate asks the turns and moves the party there;
//   * a place that can't be read says so, and Try again reads it.
import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { runCommand, type CurrentUser } from '../core/commands.ts';
import { forgetFileLinks } from '../core/files.ts';
import { forgetPackPlaces, setPlace } from '../modules/expedition/placePlay.ts';
import { createFakeDb, type FakeWorld } from '../testing/fakeDb.ts';
import { Root } from './App.tsx';
import { forgetCampaignSetting } from './campaignSetting.ts';
import { createAppRegistry } from './commandRegistry.ts';
import { TOWN_UNREAD } from './TownTiles.tsx';

vi.mock('./services.ts', async () => {
  const { createAppRegistry } = await import('./commandRegistry.ts');
  return { db: null, missingSettings: [], registry: createAppRegistry() };
});

const registry = createAppRegistry();
let world: FakeWorld;
let gmId: string;
let campaign: string;

const TOWN = {
  id: 'reedmouth',
  name: 'Reedmouth',
  type: 'area',
  parentId: 'marsh',
  settlement: { size: 'small town', watch: { text: 'Six Wardens with poles and nets.' } },
  gm: {
    text: {
      blocks: [
        { id: 'streets', p: 'Mud streets and reed roofs.' },
        { id: 'who', title: 'Mother Sedge', box: [{ p: 'She counts the boats.' }], tap: { npc: 'mother-sedge' } },
        { title: 'The Polers', box: [{ p: 'They own the ferry.' }], group: true },
      ],
    },
  },
};
const LOFT = { id: 'net-loft', name: 'The Net Loft', key: '3', type: 'location', parentId: 'reedmouth', offers: 'shop', gm: { text: { blocks: [{ id: 'nets', p: 'Nets hang from every beam.' }] } } };
const HUT = { id: 'heron-hut', name: 'Heron Hut', type: 'location', parentId: 'marsh', gm: { text: { blocks: [{ id: 'door', p: 'The door is tied with reed.' }] } } };
const MARSH = { id: 'marsh', name: 'The Low Marsh', type: 'region' };

const entry = (kind: string, data: Record<string, unknown> & { id: string; name: string }) => world.tables.library_entries.push({ id: `entry-${data.id}`, pack_id: 'pack-reed', kind, pack_entry_id: data.id, name: data.name, data });

beforeEach(async () => {
  world = createFakeDb();
  forgetFileLinks();
  forgetCampaignSetting();
  forgetPackPlaces();
  sessionStorage.clear();
  localStorage.clear();
  window.history.replaceState(null, '', '/');
  gmId = world.addPerson('priya@lantern.example', 'Priya');
  campaign = world.addCampaign('The Ash Barrows', gmId);
  world.signInAs(gmId);
  world.tables.packs.push({ id: 'pack-reed', owner_user_id: gmId, campaign_id: null, name: 'The Reed Marches', kind: 'setting', version: '1', format_version: 4, source: '', notes: '', extra_meta: {}, updated_at: '2026-10-18T12:00:00Z' });
  world.tables.campaign_packs.push({ id: 'cp-reed', campaign_id: campaign, pack_id: 'pack-reed', pack_name: 'The Reed Marches', option_choices: {}, overrides: {}, priority: 1 });
  for (const place of [MARSH, TOWN, LOFT, HUT]) entry('location', place);
  entry('npc', { id: 'mother-sedge', name: 'Mother Sedge', role: 'the harbour keeper' });
  await world.db.rpc('start_expedition' as never, { campaign, mode_id: 'dungeon' } as never);
  const gm = { id: gmId, roles: { [campaign]: 'gm' } } as CurrentUser;
  const moved = await runCommand(registry, world.db, gm, setPlace, { campaignId: campaign, group: 1, name: '', packEntry: { packId: 'pack-reed', packEntryId: TOWN.id, name: TOWN.name, data: TOWN } });
  if (!moved.ok) throw new Error(moved.message);
  // The GM has answered the arrival (#2252), or it stands over the page.
  await world.db.rpc('scene_for_gm' as never, { campaign } as never);
  for (const { arrival_id } of world.tables.town_arrivals!) await world.db.rpc('arrival_not_now' as never, { campaign, arrival: String(arrival_id) } as never);
});
afterEach(cleanup);

async function openPage(heading = 'Reedmouth') {
  const user = userEvent.setup();
  render(<Root db={world.db} />);
  await user.click(await screen.findByRole('button', { name: /The Ash Barrows/ }));
  await screen.findByRole('heading', { name: heading, level: 2 });
  return user;
}
type User = ReturnType<typeof userEvent.setup>;
const button = (name: string | RegExp) => screen.getByRole('button', { name });
/** Reads the Net Loft from the town's own list. */
async function readLoft(user: User) {
  await user.click(button('Places'));
  await user.click(await screen.findByRole('button', { name: /The Net Loft/ }));
  await screen.findByText('Nets hang from every beam.');
}
const eye = (name: string) => screen.findByRole('switch', { name: `Show players: ${name}` });
const made = (name: string) => world.tables.places.filter((p) => p.name === name && !p.undone);
const visits = () => world.tables.group_places.map((v) => [v.place_id, v.undone, v.moved_on]);
const clock = () => world.tables.campaign_clocks.find((c) => c.campaign_id === campaign)!.seconds;
async function askTurns(user: User) {
  await user.click(button('Relocate party'));
  return within(await screen.findByRole('dialog', { name: 'Turns of travel' }));
}

describe('the GM’s page of a town', () => {
  // Purpose: what stands on the page, and what a town leaves out (twn-2, twn-5, twn-7, twn-8, twn-16).
  it('has Encounter, Places, Shops, Services, the words and the full tiles, and none of the Scene’s other tiles', async () => {
    await openPage();
    expect(await screen.findByText('Mud streets and reed roofs.')).toBeTruthy();
    for (const word of ['Encounter', 'Places', 'Shops', 'Services']) expect(button(word)).toBeTruthy();
    for (const word of [/^Light/, /^Move on/, /^Region/, /^Quest/, /^Adventure/, /^Caller/, /^Next turn/]) expect(screen.queryByRole('button', { name: word })).toBeNull();
    const tiles = [...document.querySelectorAll('.book-tile')].map((tile) => tile.getAttribute('aria-label'));
    expect(tiles).toEqual(['Mother Sedge', 'The Polers', 'The watch']);
  });

  // Purpose (twn-18): the tile of an empty list stays, looks unavailable, and its tap says why; one with a shop doesn't.
  it('says that a town with no services has none, and keeps the tile', async () => {
    const user = await openPage();
    await waitFor(() => expect(button('Services').getAttribute('aria-disabled')).toBe('true'));
    expect(button('Shops').getAttribute('aria-disabled')).toBeNull();
    await user.click(button('Services'));
    expect(await screen.findByText('This town has no services.')).toBeTruthy();
  });

  // Purpose (TWN2, TWN3): reading a place moves nobody; its eye works at once, and makes the place in the campaign.
  it('reads a place of the town without moving anybody, and its first open eye makes the place', async () => {
    const user = await openPage();
    const before = visits();
    expect(before).toHaveLength(1);
    await readLoft(user);
    expect(screen.getByRole('heading', { name: '3. The Net Loft', level: 2 })).toBeTruthy();
    // The two lists are the town's own page's.
    expect(screen.queryByRole('button', { name: 'Shops' })).toBeNull();
    expect(made('The Net Loft')).toHaveLength(0);
    const nets = await eye('Nets hang from every beam.');
    expect(nets.getAttribute('aria-checked')).toBe('false');
    await user.click(nets);
    await waitFor(() => expect(made('The Net Loft')).toHaveLength(1));
    await waitFor(async () => expect((await eye('Nets hang from every beam.')).getAttribute('aria-checked')).toBe('true'));
    expect(visits()).toEqual(before);
    // The page reads the place's own row now: the same eye shuts again, and no second place is made.
    await user.click(await eye('Nets hang from every beam.'));
    await waitFor(async () => expect((await eye('Nets hang from every beam.')).getAttribute('aria-checked')).toBe('false'));
    expect(made('The Net Loft')).toHaveLength(1);
  });

  // Purpose (TWN5): the page opens where the GM was reading, and the trail leads back to the town.
  it('opens again on the place last read', async () => {
    await readLoft(await openPage());
    cleanup();
    const user = await openPage('3. The Net Loft');
    expect(await screen.findByText('Nets hang from every beam.')).toBeTruthy();
    expect(within(screen.getByRole('region', { name: '3. The Net Loft' })).getByRole('button', { name: /Reedmouth/ })).toBeTruthy();
    expect(user).toBeTruthy();
  });

  // Purpose (TWN2, r27): from a place of the town, also with the party there, the town's name opens the town's own page with
  // its two lists, and nobody moves. The place above the town still opens its list.
  it.each([false, true])('goes back to the town’s own page by its name over a place (the party is there: %s)', async (there) => {
    if (there) {
      const gm = { id: gmId, roles: { [campaign]: 'gm' } } as CurrentUser;
      const moved = await runCommand(registry, world.db, gm, setPlace, { campaignId: campaign, group: 1, name: '', packEntry: { packId: 'pack-reed', packEntryId: LOFT.id, name: LOFT.name, data: LOFT } });
      if (!moved.ok) throw new Error(moved.message);
    }
    const user = await openPage(there ? '3. The Net Loft' : 'Reedmouth');
    if (!there) await readLoft(user);
    const before = visits();
    expect(screen.queryByRole('button', { name: 'Shops' })).toBeNull();
    const trail = () => within(screen.getByRole('navigation', { name: 'Where it sits' }));
    await user.click(trail().getByRole('button', { name: 'Reedmouth' }));
    expect(await screen.findByRole('heading', { name: 'Reedmouth', level: 2 })).toBeTruthy();
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(button('Shops')).toBeTruthy();
    expect(button('Services')).toBeTruthy();
    expect(visits()).toEqual(before);
    await user.click(trail().getByRole('button', { name: 'The Low Marsh' }));
    expect(await screen.findByRole('dialog')).toBeTruthy();
  });

  // Purpose (twn-7): with two tiles or more each starts minimized, and one that was opened is open at the next visit.
  it('keeps which full tiles stand open', async () => {
    const user = await openPage();
    const fold = await screen.findByRole('button', { name: 'The Polers' });
    expect(fold.getAttribute('aria-expanded')).toBe('false');
    expect(screen.queryByText('They own the ferry.')).toBeNull();
    await user.click(fold);
    expect(screen.getByText('They own the ferry.')).toBeTruthy();
    cleanup();
    await openPage();
    expect(await screen.findByText('They own the ferry.')).toBeTruthy();
    expect(screen.queryByText('She counts the boats.')).toBeNull();
  });

  // Purpose (M36): the person's name is the sheet's title, and the eye beside the ✕ is their row's: both turn together.
  it('opens a person with their name as the title and the eye of their row', async () => {
    const user = await openPage();
    await user.click(await screen.findByRole('button', { name: 'Mother Sedge' }));
    await user.click(button(/^Open .*Mother Sedge/));
    const sheet = within(await screen.findByRole('dialog', { name: 'Mother Sedge' }));
    expect(sheet.getByRole('heading', { name: 'Mother Sedge' })).toBeTruthy();
    await user.click(await sheet.findByRole('switch', { name: 'Show players: Mother Sedge' }));
    await waitFor(() => expect(sheet.getByRole('switch', { name: 'Show players: Mother Sedge' }).getAttribute('aria-checked')).toBe('true'));
    await user.click(sheet.getByRole('button', { name: 'Close' }));
    expect((await eye('Mother Sedge')).getAttribute('aria-checked')).toBe('true');
  });

  // Purpose (#2673): of two hidden lines of one person in a town, the edit row opens the one that players were shown before,
  // though the other comes first; a tap before that is read says so, and is made again.
  it('of two hidden lines of one person, the edit row opens the one shown before', async () => {
    const [here] = made('Reedmouth');
    const line = { campaign_id: campaign, place_id: here!.id, kind: 'person', lead: null, gm_stat_line: 'NPC: mother-sedge', asset_id: null, undone: false, version: 1 };
    const [unseen, seen] = ['Mother Sedge counts boats and nets.', 'Mother Sedge waves from the quay.'];
    world.tables.place_pieces.push({ ...line, id: 'line-new', body: unseen, position: 0 }, { ...line, id: 'line-old', body: seen, position: 1 });
    world.tables.piece_shows.push({ id: 'show-old', campaign_id: campaign, group_place_id: world.tables.group_places[0]!.id, piece_id: 'line-old', group_number: 1, shown: false, shown_at: '2026-12-01T10:00:00.000Z', undone: false });
    const user = await openPage();
    await user.click(await screen.findByRole('button', { name: 'Mother Sedge' }));
    await user.click(button(/^Open .*Mother Sedge/));
    const editRow = await within(await screen.findByRole('dialog', { name: 'Mother Sedge' })).findByRole('button', { name: "Edit the piece's words" });
    await waitFor(async () => {
      if (!screen.queryByRole('dialog', { name: 'Edit piece' })) await user.click(editRow);
      expect(screen.getByRole('dialog', { name: 'Edit piece' })).toBeTruthy();
    });
    expect(within(await screen.findByRole('dialog', { name: 'Edit piece' })).getByLabelText<HTMLTextAreaElement>('What players will see').value).toBe(seen);
  });

  // Purpose: out of the town the page only reads ahead: an eye there says why it waits, and Relocate moves the party.
  it('reads a place outside the town ahead, and Relocate takes the party there', async () => {
    await world.db.rpc('start_session' as never, { campaign } as never);
    const user = await openPage();
    await user.click(button(/The Low Marsh/));
    await user.click(await screen.findByRole('button', { name: /Heron Hut/ }));
    expect(await screen.findByText('The door is tied with reed.')).toBeTruthy();
    // The eye of a line waits for the party (#2388): it makes no place, and the arrival shows the line.
    await user.click(await eye('The door is tied with reed.'));
    await waitFor(() => expect(world.tables.place_rows_ahead.map((row) => row.waiting)).toEqual([true]));
    expect(made('Heron Hut')).toHaveLength(0);
    // While the page reads ahead, Relocate is its one main button (mbm-2).
    expect(button('Relocate party').className).toContain('button-primary');
    expect(document.querySelectorAll('.button-primary')).toHaveLength(1);
    // It asks the turns first (mbm-3). No way leads there, so it opens on 0; with 0 no time passes.
    const before = [visits(), clock()];
    const turns = await askTurns(user);
    expect(turns.getByRole('group', { name: 'turns of travel' }).textContent).toBe('0');
    expect([visits(), clock()]).toEqual(before);
    await user.dblClick(turns.getByRole('button', { name: 'Relocate party' }));
    await waitFor(() => expect(made('Heron Hut')).toHaveLength(1));
    expect(clock()).toBe(before[1]);
    await waitFor(() => expect(world.tables.place_row_shows.map((row) => [row.place_id, row.shown])).toEqual([[made('Heron Hut')[0]!.id, true]]));
    // The Scene's own page is there again.
    expect(await screen.findByRole('button', { name: 'Rules' })).toBeTruthy();
    expect(screen.getByRole('heading', { name: 'Heron Hut' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Back to the Scene' })).toBeNull();
  });

  // Purpose (#2387; mbm-3, mbm-4): the pop-up suggests the turns of the pack's way out of the town; ✕ moves nobody; with
  // the turns picked, the party and the clock move together, once, however fast the button is tapped twice.
  it('Relocate suggests the turns of the way out of the town, and moves the clock with the party', async () => {
    entry('route', { id: 'town-hut', name: 'town-hut', from: 'reedmouth', to: 'heron-hut', travel: { value: 3, unit: 'turn' } });
    await world.db.rpc('start_session' as never, { campaign } as never);
    const user = await openPage();
    await user.click(button(/The Low Marsh/));
    await user.click(await screen.findByRole('button', { name: /Heron Hut/ }));
    await screen.findByText('The door is tied with reed.');
    const before = [visits(), clock()];
    await user.click((await askTurns(user)).getByRole('button', { name: 'Close' }));
    expect(screen.queryByRole('dialog', { name: 'Turns of travel' })).toBeNull();
    expect(button('Back to the Scene')).toBeTruthy();
    expect([visits(), clock()]).toEqual(before);
    const turns = await askTurns(user);
    expect(turns.getByRole('group', { name: 'turns of travel' }).textContent).toBe('3');
    await user.dblClick(turns.getByRole('button', { name: 'Relocate party' }));
    await waitFor(() => expect(made('Heron Hut')).toHaveLength(1));
    expect(await screen.findByRole('button', { name: 'Rules' })).toBeTruthy();
    expect(screen.queryByRole('dialog', { name: 'Turns of travel' })).toBeNull();
    expect(clock()).toBe(Number(before[1]) + 3 * 600);
    expect(visits()).toHaveLength(2);
  });

  // Purpose (the last review, 27): a town that lies in no region and holds no place has no list to open: a tap on what a
  // player asked for says so, and never that the pack is still being read.
  it('says that no place lies around a town alone in its pack', async () => {
    const entries = world.tables.library_entries;
    entries.splice(0, entries.length, ...entries.filter((e) => e.kind !== 'location'));
    entry('location', { ...TOWN, parentId: undefined });
    const sam = world.addPerson('sam@lantern.example', 'Sam');
    const wren = world.addCharacter(campaign, 'Wren', { ownerId: sam, approval: 'approved' });
    world.addMember(campaign, sam, 'player', wren);
    world.tables.scene_suggestions.push({ id: 'asked', campaign_id: campaign, player_user_id: sam, actor_id: wren, group_number: 1, kind: 'travel', rest_length: null, wait_for: null, route_id: 'old-road', way_by: null, grid_id: null, path: null, doors: null, feet: null, to_gm: true, passed_by: null, passed_at: null, ended_at: null, ended_by: null, undone: false, version: 1, created_at: '2026-10-18T12:00:00Z' });
    const user = await openPage();
    await screen.findByText('Mud streets and reed roofs.');
    await user.click(within(await screen.findByRole('group', { name: /^Party will/ })).getByText(/^Party will/));
    expect(await screen.findByText('No place lies around this town.')).toBeTruthy();
    expect(screen.queryByText(/Still reading/)).toBeNull();
  });

  // Purpose (M117): a read that failed says so in the card, keeps the page's tiles, and Try again reads the place.
  it('says that a place could not be read, and reads it on Try again', async () => {
    const from = world.db.from.bind(world.db) as unknown as (table: string) => unknown;
    let broken = true;
    vi.spyOn(world.db, 'from').mockImplementation(((table: string) => {
      if (table !== 'library_entries' || !broken) return from(table);
      const failed = { data: null, error: { message: 'Failed to fetch' } };
      const chain: unknown = new Proxy(() => undefined, { get: (_, key) => (key === 'then' ? (ok: (v: unknown) => unknown) => Promise.resolve(failed).then(ok) : () => chain), apply: () => chain });
      return chain;
    }) as unknown as typeof world.db.from);
    const user = await openPage();
    expect(await screen.findByText(TOWN_UNREAD)).toBeTruthy();
    expect(button('Encounter')).toBeTruthy();
    broken = false;
    await user.click(button('Try again'));
    expect(await screen.findByText('Mud streets and reed roofs.')).toBeTruthy();
    expect(screen.queryByText(TOWN_UNREAD)).toBeNull();
  });
});
