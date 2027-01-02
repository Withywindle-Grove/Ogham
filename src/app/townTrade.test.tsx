// @vitest-environment jsdom
// The way in to a town's shops and services (#2256; docs/specs/town.md, TWN3 and TWN7; mockups M85 to M87, M116 and M118;
// L2, L5), in the whole app on the stand-in database. Invented places and people only (hard rule 2). In plain words:
//   * a hidden shop gives a player the same page, the same list and the same copy on the device as a town with no shop;
//   * Move on in a row takes the player's own characters, those picked or all; the place's own tile opens its pop-up;
//   * a common one opens its pop-up at once; one the GM shuts goes from the open list; one this town is too small for, or
//     that has nothing to do, is in no list;
//   * the GM reads every row with its eye; Move on takes everybody and opens the place; the first eye of a common one shuts it;
//   * a list that is not read yet waits, and one that could not be read says so, with Try again.
import { act, cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { clearCampaignStores } from '../core/campaignStore.ts';
import { runCommand, type CurrentUser } from '../core/commands.ts';
import { registerStoreCopy } from '../core/storeCopy.ts';
import { forgetFileLinks } from '../core/files.ts';
import { showBookRow } from '../modules/expedition/bookRowShows.ts';
import { forgetPackPlaces, setPlace, toPlace } from '../modules/expedition/placePlay.ts';
import { showTownPlace } from '../modules/expedition/townPlaces.ts';
import { moveInTown } from '../modules/expedition/townWhere.ts';
import { createFakeDb, type FakeWorld } from '../testing/fakeDb.ts';
import { goOnline } from '../testing/goOnline.ts';
import { memoryStoreCopy, type MemoryStoreCopy } from '../testing/memoryStoreCopy.ts';
import { openTab } from '../testing/playerTabs.ts';
import { showInTown } from '../testing/showInTown.ts';
import { Root } from './App.tsx';
import { forgetCampaignSetting } from './campaignSetting.ts';
import { createAppRegistry } from './commandRegistry.ts';
import { TOGETHER } from './TownMap.tsx';

vi.mock('./services.ts', async () => {
  const { createAppRegistry } = await import('./commandRegistry.ts');
  return { db: null, missingSettings: [], registry: createAppRegistry() };
});

const registry = createAppRegistry();
const block = (id: string, p: string) => ({ gm: { text: { blocks: [{ id, p }] } } });
const TOWN = { id: 'reedmouth', name: 'Reedmouth', type: 'area', settlement: { size: 'small town' }, ...block('streets', 'Mud streets.') };
const LOFT = { id: 'net-loft', name: 'The Net Loft', key: '3', type: 'location', parentId: 'reedmouth', offers: 'shop', ...block('nets', 'Nets hang from every beam.') };
const SCRIBE = { id: 'ink-stair', name: 'The Scribe’s Stair', key: '10', type: 'location', parentId: 'reedmouth', offers: 'service', ...block('ink', 'Ink and wet paper.') };
const CHAPEL = { id: 'chapel', name: 'Lamp Chapel', key: '4', type: 'location', parentId: 'reedmouth', ...block('lamps', 'A hundred small lamps.') };
const INN = { id: 'eel-pot', name: 'The Eel Pot', key: '6', type: 'location', parentId: 'reedmouth', offers: ['service', 'lodging'], quality: 'common', ...block('smoke', 'Smoke and eel fat.') };
type PlaceData = typeof LOFT | typeof SCRIBE | typeof CHAPEL | typeof INN;
const STORES = { id: 'stores', name: 'Stores', kind: 'buy' };
const LENS = { id: 'lens', name: 'Lens reader', kind: 'identify', price: { gp: 5 } };
const HARBOUR = { id: 'harbour', name: 'Harbour stores', kind: 'buy', sizes: ['city'] };
const COINS = { id: 'coins', name: 'Coin table', kind: 'change' };

let world: FakeWorld;
let campaign: string;
let gm: CurrentUser;
let sam: string;
let people: Record<'wren' | 'reed' | 'ash', { user: string; actor: string }>;
let copy: MemoryStoreCopy;
let noCopy: () => void;

/** A command by the GM; who is signed in now stays so. */
async function asGm(command: { name: string }, input: unknown) {
  const was = (await world.db.auth.getUser()).data.user?.id;
  world.signInAs(gm.id);
  const done = await runCommand(registry, world.db, gm, command as never, input as never);
  if (was) world.signInAs(was);
  if (!done.ok) throw new Error(`${command.name}: ${done.message}`);
}
const placeRow = (entryId: string) => world.tables.places.find((p) => p.campaign_id === campaign && p.pack_entry_id === entryId && !p.undone)!;
const eyeAt = (key: string, name: string, shown: boolean) => asGm(showTownPlace, { campaignId: campaign, place: toPlace(placeRow('reedmouth'), null), entry: { key, name, group: 'other' }, shown });
const eye = (entry: PlaceData, shown: boolean) => eyeAt(`place:${entry.id}`, entry.name, shown);
const commonEye = (one: { id: string; name: string }, shown: boolean) => eyeAt(`service:${one.id}`, one.name, shown);
const go = (who: (keyof typeof people)[], to: string | null) => asGm(moveInTown, { campaignId: campaign, who: who.map((w) => ({ id: people[w].actor, campaignId: campaign, ownerUserId: people[w].user })), to });
const where = async () => {
  const was = (await world.db.auth.getUser()).data.user?.id;
  world.signInAs(gm.id);
  const { data } = (await world.db.rpc('town_whereabouts' as never, { campaign } as never)) as { data: { actor_id: string; entry_key: string | null }[] };
  if (was) world.signInAs(was);
  return Object.fromEntries(Object.entries(people).map(([name, { actor }]) => [name, data.find((row) => row.actor_id === actor)?.entry_key]));
};

/** The party in Reedmouth with these places and these common ones, its expedition ended unless `trip`. */
async function given({ places = [LOFT, SCRIBE, CHAPEL], common = [STORES, LENS, HARBOUR, COINS], trip = false, changing = false }: { places?: PlaceData[]; common?: object[]; trip?: boolean; changing?: boolean } = {}) {
  const entry = (kind: string, data: { id: string; name: string }) => world.tables.library_entries.push({ id: `entry-${data.id}`, pack_id: 'pack-reed', kind, pack_entry_id: data.id, name: data.name, data });
  for (const place of [TOWN, ...places]) entry('location', place);
  entry('rulesSet', { id: 'reed-rules', name: 'Reed rules', currency: [{ key: 'gp', label: 'gp', valueInBase: 100 }, { key: 'sp', label: 'sp', valueInBase: 10 }], settlement: { services: common }, ...(changing ? { betweenAdventures: { coinChanging: true } } : {}) } as { id: string; name: string });
  world.signInAs(gm.id);
  await world.db.rpc('start_expedition' as never, { campaign, mode_id: 'dungeon' } as never);
  await asGm(setPlace, { campaignId: campaign, group: 1, name: '', packEntry: { packId: 'pack-reed', packEntryId: TOWN.id, name: TOWN.name, data: TOWN } });
  await asGm(showBookRow, { campaignId: campaign, placeId: String(placeRow('reedmouth').id), group: 1, rowId: 'streets' });
  if (trip) return;
  const on = world.tables.expeditions.find((e) => e.campaign_id === campaign && !e.ended_at && !e.undone)!;
  await world.db.rpc('end_expedition' as never, { expedition: String(on.id), seen_version: Number(on.version) } as never);
}

/** A world of one GM, Sam with Wren and Reed, and Jo with Ash; the pack is attached and empty. */
function fresh() {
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
  sam = world.addPerson('sam@lantern.example', 'Sam');
  const jo = world.addPerson('jo@lantern.example', 'Jo');
  const actor = (name: string, user: string) => ({ user, actor: world.addCharacter(campaign, name, { ownerId: user, approval: 'approved' }) });
  people = { wren: actor('Wren', sam), reed: actor('Reed', sam), ash: actor('Ash', jo) };
  world.addMember(campaign, sam, 'player', people.wren.actor);
  world.addMember(campaign, jo, 'player', people.ash.actor);
  world.tables.packs.push({ id: 'pack-reed', owner_user_id: gmId, campaign_id: null, name: 'The Reed Marches', kind: 'setting', version: '1', format_version: 4, source: '', notes: '', extra_meta: {}, updated_at: '2026-12-01T00:00:00Z' });
  world.tables.campaign_packs.push({ id: 'cp-reed', campaign_id: campaign, pack_id: 'pack-reed', pack_name: 'The Reed Marches', option_choices: {}, overrides: {}, priority: 1 });
}
beforeEach(() => {
  fresh();
  copy = memoryStoreCopy();
  noCopy = registerStoreCopy(copy);
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  clearCampaignStores(world.db, null);
  noCopy();
});

type User = ReturnType<typeof userEvent.setup>;
async function open(as: 'gm' | 'player'): Promise<User> {
  world.signInAs(as === 'gm' ? gm.id : sam);
  const user = userEvent.setup();
  render(<Root db={world.db} />);
  await user.click(await screen.findByRole('button', { name: /The Ash Barrows/ }));
  if (as === 'player') await openTab(user, 'Scene');
  await waitFor(() => expect(document.querySelector('.town-page [data-area="actions"] button')).toBeTruthy());
  return user;
}
const area = () => document.querySelector<HTMLElement>('.town-page [data-area="actions"]')!;
const tile = (name: string) => within(area()).getByRole('button', { name });
const sheet = (name: string) => within(screen.getByRole('dialog', { name }));
const names = () => [...document.querySelectorAll('.town-list .place-row__name')].map((el) => el.textContent);
/** Opens a list, and waits for its rows. */
async function openList(user: User, name: 'Shops' | 'Services', rows: string[]) {
  await waitFor(() => expect(tile(name).getAttribute('aria-disabled')).toBeNull());
  await user.click(tile(name));
  await waitFor(() => expect(names()).toEqual(rows));
  return sheet(name);
}
/** Made ids and the time of day differ from one run to the next; nothing else may. */
const plain = (words: string) => words.replace(/[0-9a-f]{8}-[0-9a-f-]{27}|[«:_]r[0-9a-z]+[»:_]?|\d{4}-\d\d-\d\dT[\d:.]+(Z|\+00:00)/g, '#');

describe('a shop that is hidden', () => {
  /** What a player's device draws and keeps in a town with these places, each eye shut. */
  async function drawnAndKept(places: PlaceData[]) {
    fresh();
    copy = memoryStoreCopy();
    noCopy();
    noCopy = registerStoreCopy(copy);
    await given({ places, common: [] });
    await eye(CHAPEL, true);
    const user = await open('player');
    await waitFor(() => expect(tile('Shops').getAttribute('aria-disabled')).toBe('true'));
    const tiles = plain(area().outerHTML);
    const said: string[] = [];
    for (const [word, words] of [['Shops', 'You know of no shops here.'], ['Services', 'You know of no services here.']] as const) {
      await user.click(tile(word));
      expect(await screen.findByText(words)).toBeTruthy();
      said.push(plain(document.querySelector('.town-page')!.outerHTML));
      await user.keyboard('{Escape}');
    }
    await waitFor(() => expect([...copy.records.values()].some((r) => JSON.stringify(r.value, (_k, v: unknown) => (v instanceof Map ? [...v] : v)).includes(CHAPEL.name))).toBe(true), { timeout: 4000 });
    const town = [...copy.records.values()].map((r) => JSON.stringify(r.value, (_k, v: unknown) => (v instanceof Map || v instanceof Set ? [...v] : v)));
    const kept = plain(JSON.stringify([town.filter((words) => words.includes(CHAPEL.name)), { ...localStorage }, { ...sessionStorage }]));
    const whole = document.body.innerHTML + town.join('');
    cleanup();
    clearCampaignStores(world.db, null);
    return { tiles, said, kept, whole };
  }

  // Purpose (L2, L5): byte for byte, a town that hides a shop and a service is a town that has none: in the tiles, in what a
  // tap says, and in what stays on the device.
  it('gives a player the same answer as no shop, byte for byte', async () => {
    const none = await drawnAndKept([CHAPEL]);
    const hidden = await drawnAndKept([LOFT, SCRIBE, CHAPEL]);
    expect(hidden.tiles).toBe(none.tiles);
    expect(hidden.said).toEqual(none.said);
    expect(hidden.kept).toBe(none.kept);
    for (const secret of [LOFT.name, LOFT.id, SCRIBE.name, SCRIBE.id]) expect(hidden.whole).not.toContain(secret);
  });

  // Purpose (L2): a list with one shown shop is the same list whether another is hidden or is not there at all.
  it('leaves no trace in a list that has another shop', async () => {
    const listOf = async (places: PlaceData[]) => {
      fresh();
      await given({ places, common: [STORES] });
      await eye(LOFT, true);
      const user = await open('player');
      await openList(user, 'Shops', ['The Net Loft', 'Stores']);
      const drawn = plain(screen.getByRole('dialog', { name: 'Shops' }).outerHTML);
      cleanup();
      clearCampaignStores(world.db, null);
      return drawn;
    };
    const cellar = { ...LOFT, id: 'tar-cellar', name: 'The Tar Cellar', key: '7' };
    expect(await listOf([LOFT, cellar])).toBe(await listOf([LOFT]));
  });
});

describe('a player’s lists', () => {
  // Purpose (M85, twn-19): the town's own first by number, then the common ones that this size of town has; Move on takes
  // all of the reader's own and nobody else, and the list closes.
  it('lists the shops, and Move on takes the player’s own characters there', async () => {
    await given();
    await eye(LOFT, true);
    const user = await open('player');
    const list = await openList(user, 'Shops', ['The Net Loft', 'Stores']);
    expect(list.queryByRole('switch')).toBeNull();
    await user.click(list.getByRole('button', { name: 'Move on: The Net Loft' }));
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Shops' })).toBeNull());
    expect(await where()).toEqual({ wren: 'place:net-loft', reed: 'place:net-loft', ash: null });
    // The page is the shop's now: one tile, which opens it.
    await user.click(await within(area()).findByRole('button', { name: 'Shop' }));
    expect(await screen.findByRole('dialog', { name: '3. The Net Loft' })).toBeTruthy();
    expect(within(area()).queryByRole('button', { name: 'Shops' })).toBeNull();
  });

  // Purpose (TWN3, TWN11): the page of an inn has a tile for each thing it offers, and Lodgings and food opens the inn's.
  it('has Lodgings and food on the page of an inn', async () => {
    await given({ places: [INN, CHAPEL] });
    await eye(INN, true);
    await go(['wren', 'reed'], 'place:eel-pot');
    const user = await open('player');
    await waitFor(() => expect([...area().querySelectorAll('button')].map((b) => b.textContent)).toEqual(['Services', 'Lodgings and food']));
    await user.click(tile('Lodgings and food'));
    expect(await screen.findByRole('dialog', { name: 'Lodgings and food' })).toBeTruthy();
  });

  // Purpose (twn-11): one of two characters picked goes alone; a second tap says that they are there, and writes nothing.
  it('takes only the character who is picked', async () => {
    await given();
    await eye(SCRIBE, true);
    await go(['reed'], 'place:ink-stair');
    const user = await open('player');
    const list = await openList(user, 'Services', ['The Scribe’s Stair', 'Lens reader']);
    await user.click(list.getByRole('button', { name: 'Reed' }));
    const before = world.tables.character_settlements.length;
    await user.click(list.getByRole('button', { name: 'Move on: The Scribe’s Stair' }));
    expect(await screen.findByText('Reed is there already.')).toBeTruthy();
    expect(world.tables.character_settlements).toHaveLength(before);
    await user.keyboard('{Escape}');
    await user.click(sheet('Services').getByRole('button', { name: 'Reed' }));
    await user.click(sheet('Services').getByRole('button', { name: 'Move on: The Scribe’s Stair' }));
    await waitFor(async () => expect(await where()).toEqual({ wren: 'place:ink-stair', reed: 'place:ink-stair', ash: null }));
  });

  // Purpose: without a connection Move on says so, moves nobody, and the list stays.
  it('moves nobody without a connection', async () => {
    await given();
    await eye(LOFT, true);
    const user = await open('player');
    const list = await openList(user, 'Shops', ['The Net Loft', 'Stores']);
    act(() => goOnline(false));
    await user.click(list.getByRole('button', { name: 'Move on: The Net Loft' }));
    expect(await screen.findByText('You’re offline. Move on when you’re back.')).toBeTruthy();
    expect(names()).toEqual(['The Net Loft', 'Stores']);
    expect(await where()).toEqual({ wren: null, reed: null, ash: null });
    act(() => goOnline(true));
  });

  // Purpose (TWN7): a common one opens its pop-up at once, from the town's own page, and nobody moves.
  it.each([
    ['Shops', 'Stores', ['Stores']],
    ['Services', 'Lens reader', ['Coin table', 'Lens reader']],
    ['Services', 'Coin table', ['Coin table', 'Lens reader']],
  ] as const)('opens %s, %s at once', async (list, name, rows) => {
    await given({ changing: true });
    const user = await open('player');
    await user.click((await openList(user, list, [...rows])).getByRole('button', { name }));
    expect(await screen.findByRole('dialog', { name })).toBeTruthy();
    expect(screen.queryByRole('dialog', { name: list })).toBeNull();
    expect(await where()).toEqual({ wren: null, reed: null, ash: null });
  });

  // Purpose (L15, hard rule 5): the GM shuts an eye while the list is open: the row goes; with the last one it says what a
  // town with none says.
  it('drops a row that the GM shuts', async () => {
    await given();
    await eye(LOFT, true);
    const user = await open('player');
    await openList(user, 'Shops', ['The Net Loft', 'Stores']);
    await act(() => eye(LOFT, false));
    await waitFor(() => expect(names()).toEqual(['Stores']));
    expect(document.body.innerHTML).not.toContain('Net Loft');
    await act(() => commonEye(STORES, false));
    expect(await sheet('Shops').findByText('You know of no shops here.')).toBeTruthy();
  });

  // Purpose: on an expedition the party moves as one, so Move on says whom to ask; the common ones open as before.
  it('says that the party moves together on an expedition', async () => {
    await given({ trip: true });
    await showInTown(world, gm.id, campaign, [{ key: 'place:net-loft', name: LOFT.name, group: 'shop' }]);
    const user = await open('player');
    await user.click((await openList(user, 'Shops', ['The Net Loft', 'Stores'])).getByRole('button', { name: 'Move on: The Net Loft' }));
    expect(await screen.findByText(TOGETHER.title)).toBeTruthy();
    await user.keyboard('{Escape}');
    await user.click(sheet('Shops').getByRole('button', { name: 'Stores' }));
    expect(await screen.findByRole('dialog', { name: 'Stores' })).toBeTruthy();
  });

  /** On an expedition: the place is told to the players, and the party goes there. */
  const partyAt = async (place: PlaceData) => {
    await showInTown(world, gm.id, campaign, [{ key: `place:${place.id}`, name: place.name, group: 'other' }]);
    await asGm(setPlace, { campaignId: campaign, group: 1, name: '', packEntry: { packId: 'pack-reed', packEntryId: place.id, name: place.name, data: place } });
  };

  const trailTo = (name: string) => within(screen.getByRole('navigation', { name: 'Where it sits' })).getByRole('button', { name });
  const areaWords = () => [...area().querySelectorAll('button')].map((b) => b.textContent);

  // Purpose (TWN2, r27): from a shop the town's name leads a player back to the town's own page, with the common shops and
  // services, and its words; nobody moves, and Back gives the shop's page again. Another character's move does not end the
  // reading. With the town not named to them it reads "The town", and its name stands nowhere.
  it.each([['Reedmouth', true], ['The town', false]] as const)('goes back to the page of %s from a place in it', async (town, known) => {
    await given({ trip: known });
    if (known) {
      await showInTown(world, gm.id, campaign, [{ key: 'place:net-loft', name: LOFT.name, group: 'shop' }]);
      const trip = world.tables.expeditions.find((e) => e.campaign_id === campaign && !e.ended_at && !e.undone)!;
      world.signInAs(gm.id);
      await world.db.rpc('end_expedition' as never, { expedition: String(trip.id), seen_version: Number(trip.version) } as never);
    } else await eye(LOFT, true);
    await go(['wren', 'reed'], 'place:net-loft');
    const user = await open('player');
    await waitFor(() => expect(areaWords()).toEqual(['Shop']));
    await user.click(trailTo(town));
    expect(await screen.findByRole('heading', { name: town })).toBeTruthy();
    expect(areaWords()).toEqual(['Shops', 'Services']);
    if (known) expect(screen.getByText('Mud streets.')).toBeTruthy();
    else expect(document.body.textContent).not.toMatch(/Reedmouth|Mud streets/);
    await user.click((await openList(user, 'Shops', ['The Net Loft', 'Stores'])).getByRole('button', { name: 'Stores' }));
    expect(await screen.findByRole('dialog', { name: 'Stores' })).toBeTruthy();
    await user.keyboard('{Escape}');
    await act(() => go(['ash'], 'place:net-loft'));
    await act(() => eye(SCRIBE, true));
    await openList(user, 'Services', ['The Scribe’s Stair', 'Lens reader']);
    await user.keyboard('{Escape}');
    expect(screen.getByRole('heading', { name: town })).toBeTruthy();
    expect(areaWords()).toEqual(['Shops', 'Services']);
    expect(await where()).toEqual({ wren: 'place:net-loft', reed: 'place:net-loft', ash: 'place:net-loft' });
    await user.click(screen.getByRole('button', { name: 'Back to the Scene' }));
    expect(await screen.findByRole('heading', { name: '3. The Net Loft' })).toBeTruthy();
    expect(areaWords()).toEqual(['Shop']);
  });

  // Purpose (TWN2): a move ends the reading: the page is the new place's, and a return to the first place does not open the town again.
  it('leaves the town’s page when the character moves on', async () => {
    await given();
    await eye(LOFT, true);
    await eye(SCRIBE, true);
    await go(['wren', 'reed'], 'place:net-loft');
    const user = await open('player');
    await user.click(trailTo('The town'));
    const list = await openList(user, 'Services', ['The Scribe’s Stair', 'Lens reader']);
    await user.click(list.getByRole('button', { name: 'Move on: The Scribe’s Stair' }));
    await waitFor(() => expect(areaWords()).toEqual(['Services']));
    expect(screen.getByRole('heading', { name: /The Scribe’s Stair/ })).toBeTruthy();
    await act(() => go(['wren', 'reed'], 'place:net-loft'));
    await waitFor(() => expect(areaWords()).toEqual(['Shop']));
  });

  // Purpose (TWN2): the same way back on an expedition, where the party stands at a shop.
  it('goes back to the town’s page on an expedition', async () => {
    await given({ trip: true, places: [LOFT, INN] });
    await partyAt(LOFT);
    const user = await open('player');
    await waitFor(() => expect(areaWords()).toEqual(['Shop']));
    await user.click(trailTo('Reedmouth'));
    expect(await screen.findByRole('heading', { name: 'Reedmouth' })).toBeTruthy();
    expect(areaWords()).toEqual(['Shops', 'Services']);
  });

  // Purpose (TWN3, TWN6; the last review, 6): with the party at a shop or an inn on an expedition, a player has the tiles
  // of that place, as between expeditions, and a tile opens its pop-up.
  it.each([
    ['a shop', LOFT, ['Shop'], 'Shop', 'The Net Loft'],
    ['an inn', INN, ['Services', 'Lodgings and food'], 'Lodgings and food', 'Lodgings and food'],
  ] as const)('has the tiles of %s where the party stands on an expedition', async (_what, place, tiles, tap, title) => {
    await given({ trip: true, places: [LOFT, INN] });
    await partyAt(place);
    const user = await open('player');
    await waitFor(() => expect([...area().querySelectorAll('button')].map((b) => b.textContent)).toEqual(tiles));
    await user.click(tile(tap));
    expect(await screen.findByRole('dialog', { name: title })).toBeTruthy();
  });

  // Purpose (TWN1; the last review, 6): the tiles are those of the reader's own place: one who stayed in a shop while the
  // party is away on an expedition keeps the shop's.
  it('keeps the tiles of their own place for one who stayed while the party is away', async () => {
    const hut = { id: 'heron-hut', name: 'Heron Hut', type: 'location', ...block('door', 'The door is tied with reed.') };
    await given({ places: [LOFT, INN, hut as unknown as PlaceData] });
    await go(['wren', 'reed'], 'place:net-loft');
    const stay = world.tables.actors.filter((a) => a.id === people.wren.actor || a.id === people.reed.actor);
    // As the Start sheet leaves them out: who is not here at the start does not go.
    for (const one of stay) one.status = 'archived';
    world.signInAs(gm.id);
    await world.db.rpc('start_expedition' as never, { campaign, mode_id: 'dungeon' } as never);
    await asGm(setPlace, { campaignId: campaign, group: 1, name: '', packEntry: { packId: 'pack-reed', packEntryId: hut.id, name: hut.name, data: hut } });
    for (const one of stay) one.status = 'active';
    const user = await open('player');
    await waitFor(() => expect([...area().querySelectorAll('button')].map((b) => b.textContent)).toEqual(['Shop']));
    await user.click(tile('Shop'));
    expect(await screen.findByRole('dialog', { name: '3. The Net Loft' })).toBeTruthy();
    expect(document.body.textContent).not.toContain('Heron Hut');
  });

  // Purpose: in the town itself on an expedition the tiles are the town's own lists, though its names hold a shop and an inn.
  it('keeps Shops and Services in the town itself on an expedition', async () => {
    await given({ trip: true, places: [LOFT, INN] });
    await showInTown(world, gm.id, campaign, [LOFT, INN].map((place) => ({ key: `place:${place.id}`, name: place.name, group: 'other' as const })));
    await open('player');
    await waitFor(() => expect(tile('Shops').getAttribute('aria-disabled')).toBeNull());
    expect([...area().querySelectorAll('button')].map((b) => b.textContent)).toEqual(['Shops', 'Services']);
  });

  // Purpose (the last review, 6): the read that finds the group's place gets no answer: the page says so, and Try again
  // brings the tiles.
  it('says that the place where the party stands could not be read', async () => {
    await given({ trip: true, places: [INN] });
    await partyAt(INN);
    const rpc = world.db.rpc.bind(world.db) as (name: string, args?: unknown) => unknown;
    let fails = true;
    Object.assign(world.db, { rpc: (name: string, args?: unknown) => (fails && name === 'town_inn_for_players' ? Promise.resolve({ data: null, error: { message: 'no answer' } }) : rpc(name, args)) });
    const user = await open('player');
    expect(await within(area()).findByText('Couldn’t read this place. Check your connection and try again.')).toBeTruthy();
    fails = false;
    await user.click(tile('Try again'));
    expect(await within(area()).findByRole('button', { name: 'Lodgings and food' })).toBeTruthy();
  });

  // Purpose (M118): on an expedition the names are a read of their own. When it gets no answer the tiles don't say that there
  // is nothing: the list says that it could not be read, and Try again reads it.
  it('says that the shops could not be read, and reads them again', async () => {
    await given({ trip: true });
    await showInTown(world, gm.id, campaign, [{ key: 'place:net-loft', name: LOFT.name, group: 'shop' }]);
    const rpc = world.db.rpc.bind(world.db) as (name: string, args?: unknown) => unknown;
    let fails = true;
    Object.assign(world.db, { rpc: (name: string, args?: unknown) => (fails && name === 'town_names_for_players' ? Promise.resolve({ data: null, error: { message: 'no answer' } }) : rpc(name, args)) });
    const user = await open('player');
    await user.click(tile('Shops'));
    expect(await sheet('Shops').findByText('Couldn’t read the shops. Check your connection and try again.')).toBeTruthy();
    fails = false;
    await user.click(sheet('Shops').getByRole('button', { name: 'Try again' }));
    await waitFor(() => expect(names()).toEqual(['The Net Loft', 'Stores']));
  });
});

describe('the GM’s lists', () => {
  // Purpose (M87): every service of the town with its eye, shut or open; an eye turns one name, and a common one starts open.
  it('has an eye on each row', async () => {
    await given();
    const user = await open('gm');
    const list = await openList(user, 'Services', ['The Scribe’s Stair', 'Lens reader']);
    const scribe = () => list.getByRole('switch', { name: 'Show players: The Scribe’s Stair' });
    const lens = () => list.getByRole('switch', { name: 'Show players: Lens reader' });
    await waitFor(() => expect([scribe(), lens()].map((s) => s.getAttribute('aria-checked'))).toEqual(['false', 'true']));
    await user.click(lens());
    await waitFor(() => expect(placeRow('reedmouth').town).toMatchObject({ 'service:lens': { shown: false } }));
    await waitFor(() => expect(lens().getAttribute('aria-checked')).toBe('false'));
    await user.click(scribe());
    await waitFor(() => expect(scribe().getAttribute('aria-checked')).toBe('true'));
    expect(Object.keys(placeRow('reedmouth').town as object).sort()).toEqual(['place:ink-stair', 'service:lens']);
  });

  // Purpose (twn-11, twn-19): the GM's Move on takes everybody, or the ones picked, and the page opens where they went; the
  // place's tile opens the GM's pop-up.
  it('moves the characters, and opens the place', async () => {
    await given();
    const user = await open('gm');
    await user.click((await openList(user, 'Services', ['The Scribe’s Stair', 'Lens reader'])).getByRole('button', { name: 'Move on: The Scribe’s Stair' }));
    expect(await screen.findByText('Ink and wet paper.')).toBeTruthy();
    expect(await where()).toEqual({ wren: 'place:ink-stair', reed: 'place:ink-stair', ash: 'place:ink-stair' });
    expect(screen.queryByRole('dialog')).toBeNull();
    await user.click(tile('Services'));
    expect(await screen.findByRole('dialog', { name: /The Scribe’s Stair/ })).toBeTruthy();
  });

  // Purpose: on an expedition the party goes as one; without a connection it goes nowhere.
  it('moves the party as one on an expedition', async () => {
    await given({ trip: true });
    const user = await open('gm');
    const offline = await openList(user, 'Services', ['The Scribe’s Stair', 'Lens reader']);
    act(() => goOnline(false));
    await user.click(offline.getByRole('button', { name: 'Move on: The Scribe’s Stair' }));
    expect(await screen.findByText('You’re offline. Move on when you’re back.')).toBeTruthy();
    expect(placeRow('ink-stair')).toBeUndefined();
    act(() => goOnline(true));
    await user.keyboard('{Escape}{Escape}');
    await user.click((await openList(user, 'Services', ['The Scribe’s Stair', 'Lens reader'])).getByRole('button', { name: 'Move on: The Scribe’s Stair' }));
    await waitFor(() => expect(world.tables.group_places.some((visit) => visit.place_id === placeRow('ink-stair')?.id && !visit.undone)).toBe(true));
    expect(world.tables.character_settlements).toEqual([]);
  });

  // Purpose (TWN7, TWN11): a common shop opens the GM's shop; the page of an inn has both its tiles, and each opens its own.
  it('opens the GM’s shop, and the inn’s two pop-ups', async () => {
    await given({ places: [INN, LOFT] });
    const user = await open('gm');
    await user.click((await openList(user, 'Shops', ['The Net Loft', 'Stores'])).getByRole('button', { name: 'Stores' }));
    expect(await screen.findByRole('dialog', { name: 'Stores' })).toBeTruthy();
    await user.keyboard('{Escape}');
    await user.click((await openList(user, 'Services', ['The Eel Pot', 'Lens reader'])).getByRole('button', { name: 'Move on: The Eel Pot' }));
    await screen.findByText('Smoke and eel fat.');
    expect([...area().querySelectorAll('button')].map((b) => b.textContent)).toEqual(['Services', 'Lodgings and food']);
    await user.click(tile('Lodgings and food'));
    expect(await screen.findByRole('dialog', { name: 'Lodgings and food' })).toBeTruthy();
  });

  // Purpose (#2280): the common ones come from the setting. When it could not be read, the list says so and is not drawn
  // without them; Try again reads it, and every row is there.
  it('says that the shops could not be read when the setting got no answer, and reads them again', async () => {
    await given();
    const rpc = world.db.rpc.bind(world.db) as (name: string, args?: unknown) => unknown;
    let fails = true;
    Object.assign(world.db, { rpc: (name: string, args?: unknown) => (fails && name === 'campaign_rules' ? Promise.resolve({ data: null, error: { message: 'no answer' } }) : rpc(name, args)) });
    const user = await open('gm');
    await user.click(tile('Shops'));
    expect(await sheet('Shops').findByText('Couldn’t read the shops. Check your connection and try again.')).toBeTruthy();
    expect(names()).toEqual([]);
    fails = false;
    await user.click(sheet('Shops').getByRole('button', { name: 'Try again' }));
    await waitFor(() => expect(names()).toEqual(['The Net Loft', 'Stores']));
    expect(sheet('Shops').queryByText(/Couldn’t read/)).toBeNull();
  });

  // Purpose (twn-18): a town with nothing says so from the grey tile, and no list opens.
  it('says that a town has no shops', async () => {
    await given({ places: [CHAPEL], common: [HARBOUR, COINS] });
    const user = await open('gm');
    await waitFor(() => expect(tile('Shops').getAttribute('aria-disabled')).toBe('true'));
    await user.click(tile('Shops'));
    expect(await screen.findByText('This town has no shops.')).toBeTruthy();
    expect(screen.queryByRole('dialog', { name: 'Shops' })).toBeNull();
    // Nobody changes or stores coins in this setting, so the money changer is no service here.
    expect(tile('Services').getAttribute('aria-disabled')).toBe('true');
  });
});
