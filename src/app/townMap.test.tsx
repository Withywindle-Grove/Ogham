// @vitest-environment jsdom
// The big map of a town, its key, Places and "Move all here" (#2250; docs/specs/town.md, TWN5; mockups M54, M55, M106 to
// M108, M111, M119 and M139), in the whole app on the stand-in database. Invented places and people only (hard rule 2).
// Taps on the picture itself are in tests/layout/townMap.spec.ts: jsdom draws no picture. In plain words:
//   * a player picks a place, then Move on: their own characters go, those picked or all; with nothing picked it says so;
//   * a place the GM shuts while the list is open goes from it;
//   * the key and Move on work with a picture that failed; the key's eye shut, no line stands beside the map;
//   * the GM's tap on a place opens its page and moves nobody; each eye opens a name;
//   * "Move all here" takes everybody elsewhere, "Move 1 here" the one picked, and the row goes when all are there;
//   * on an expedition the party moves as one, and a player is told so.
import { act, cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { runCommand, type CurrentUser } from '../core/commands.ts';
import { forgetFileLinks } from '../core/files.ts';
import { hideBookRow, showBookRow } from '../modules/expedition/bookRowShows.ts';
import { forgetPackPlaces, setPlace, toPlace } from '../modules/expedition/placePlay.ts';
import { showTownKey } from '../modules/expedition/townNames.ts';
import { showTownPlace } from '../modules/expedition/townPlaces.ts';
import { moveInTown } from '../modules/expedition/townWhere.ts';
import { createFakeDb, type FakeWorld } from '../testing/fakeDb.ts';
import { openTab } from '../testing/playerTabs.ts';
import { showInTown } from '../testing/showInTown.ts';
import { Root } from './App.tsx';
import { forgetCampaignSetting } from './campaignSetting.ts';
import { createAppRegistry } from './commandRegistry.ts';
import { PICK_FIRST, TOGETHER } from './TownMap.tsx';
import { MAP_EYE_LABEL } from './PlaceMap.tsx';
import { KEY_EYE_LABEL, MAP_NOT_HELD } from './useGmTownMap.tsx';

vi.mock('./services.ts', async () => {
  const { createAppRegistry } = await import('./commandRegistry.ts');
  return { db: null, missingSettings: [], registry: createAppRegistry() };
});

const registry = createAppRegistry();
const block = (id: string, p: string) => ({ gm: { text: { blocks: [{ id, p }] } } });
const TOWN = { id: 'reedmouth', name: 'Reedmouth', type: 'area', settlement: { size: 'small town' }, ...block('streets', 'Mud streets.') };
const LOFT = { id: 'net-loft', name: 'The Net Loft', key: '3', type: 'location', parentId: 'reedmouth', offers: 'shop', ...block('nets', 'Nets hang from every beam.') };
const QUAY = { id: 'long-quay', name: 'The Long Quay', key: '10', type: 'location', parentId: 'reedmouth', ...block('ropes', 'Ropes and tar.') };

let world: FakeWorld;
let campaign: string;
let gm: CurrentUser;
let sam: string;
let people: Record<'wren' | 'reed' | 'ash', { user: string; actor: string }>;

/** A command by the GM; who is signed in now stays so. */
async function asGm(command: { name: string }, input: unknown) {
  const was = (await world.db.auth.getUser()).data.user?.id;
  world.signInAs(gm.id);
  const done = await runCommand(registry, world.db, gm, command as never, input as never);
  if (was) world.signInAs(was);
  if (!done.ok) throw new Error(`${command.name}: ${done.message}`);
}
const placeRow = (entryId: string) => world.tables.places.find((p) => p.campaign_id === campaign && p.pack_entry_id === entryId && !p.undone)!;
const eye = (entry: typeof LOFT | typeof QUAY, shown: boolean) => asGm(showTownPlace, { campaignId: campaign, place: toPlace(placeRow('reedmouth'), null), entry: { key: `place:${entry.id}`, name: entry.name, group: 'other' }, shown });
const keyEye = (shown: boolean) => asGm(showTownKey, { campaignId: campaign, place: toPlace(placeRow('reedmouth'), null), shown });
const go = (who: (keyof typeof people)[], to: string | null) => asGm(moveInTown, { campaignId: campaign, who: who.map((w) => ({ id: people[w].actor, campaignId: campaign, ownerUserId: people[w].user })), to });
async function end() {
  world.signInAs(gm.id);
  const trip = world.tables.expeditions.find((e) => e.campaign_id === campaign && !e.ended_at && !e.undone)!;
  await world.db.rpc('end_expedition' as never, { expedition: String(trip.id), seen_version: Number(trip.version) } as never);
}
/** Where each character stands now, by the place's key; null: on the town's own page. */
const where = async () => {
  const was = (await world.db.auth.getUser()).data.user?.id;
  world.signInAs(gm.id);
  const { data } = (await world.db.rpc('town_whereabouts' as never, { campaign } as never)) as { data: { actor_id: string; entry_key: string | null }[] };
  if (was) world.signInAs(was);
  return Object.fromEntries(Object.entries(people).map(([name, { actor }]) => [name, data.find((row) => row.actor_id === actor)?.entry_key]));
};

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
  sam = world.addPerson('sam@lantern.example', 'Sam');
  const jo = world.addPerson('jo@lantern.example', 'Jo');
  const actor = (name: string, user: string) => ({ user, actor: world.addCharacter(campaign, name, { ownerId: user }) });
  people = { wren: actor('Wren', sam), reed: actor('Reed', sam), ash: actor('Ash', jo) };
  world.addMember(campaign, sam, 'player', people.wren.actor);
  world.addMember(campaign, jo, 'player', people.ash.actor);
  world.signInAs(gmId);
  world.tables.packs.push({ id: 'pack-reed', owner_user_id: gmId, campaign_id: null, name: 'The Reed Marches', kind: 'setting', version: '1', format_version: 4, source: '', notes: '', extra_meta: {}, updated_at: '2026-12-01T00:00:00Z' });
  world.tables.campaign_packs.push({ id: 'cp-reed', campaign_id: campaign, pack_id: 'pack-reed', pack_name: 'The Reed Marches', option_choices: {}, overrides: {}, priority: 1 });
  for (const place of [TOWN, LOFT, QUAY]) world.tables.library_entries.push({ id: `entry-${place.id}`, pack_id: 'pack-reed', kind: 'location', pack_entry_id: place.id, name: place.name, data: place });
  await world.db.rpc('start_expedition' as never, { campaign, mode_id: 'dungeon' } as never);
  await asGm(setPlace, { campaignId: campaign, group: 1, name: '', packEntry: { packId: 'pack-reed', packEntryId: TOWN.id, name: TOWN.name, data: TOWN } });
  await asGm(showBookRow, { campaignId: campaign, placeId: String(placeRow('reedmouth').id), group: 1, rowId: 'streets' });
});
afterEach(cleanup);

/** The town's map, a picture that never comes: its file is not on the stand-in. */
function addMap() {
  world.tables.assets.push({ id: 'asset-map', campaign_id: campaign, kind: 'map', name: 'Reedmouth, drawn', visibility: 'all' });
  placeRow('reedmouth').map_asset_id = 'asset-map';
}
async function open(as: 'gm' | 'player') {
  world.signInAs(as === 'gm' ? gm.id : sam);
  const user = userEvent.setup();
  render(<Root db={world.db} />);
  await user.click(await screen.findByRole('button', { name: /The Ash Barrows/ }));
  if (as === 'player') await openTab(user, 'Scene');
  await waitFor(() => expect(document.querySelector('.town-page')).toBeTruthy());
  return user;
}
const button = (name: string | RegExp) => screen.findByRole('button', { name });
const sheet = (name: string | RegExp = 'Places') => within(screen.getByRole('dialog', { name }));
const lines = () => [...document.querySelectorAll('.town-rows .place-row__name')].map((el) => el.textContent);
const row = (name: string) => [...document.querySelectorAll('.town-rows .place-row')].find((el) => el.textContent?.includes(name))!;

describe('a player’s Places', () => {
  // Purpose (M106, M107): the list is in the map's order; Move on asks for a place first; then all of their own go, nobody else.
  it('moves the player’s own characters to the place they picked', async () => {
    await end();
    await eye(QUAY, true);
    await eye(LOFT, true);
    const user = await open('player');
    await user.click(await button('Places'));
    expect(lines()).toEqual(['The Net Loft', 'The Long Quay']);
    await user.click(sheet().getByRole('button', { name: 'Move on' }));
    expect(await screen.findByText(PICK_FIRST)).toBeTruthy();
    expect(await where()).toEqual({ wren: null, reed: null, ash: null });
    await user.keyboard('{Escape}');
    await user.click(sheet().getByRole('button', { name: /The Long Quay/ }));
    expect(sheet().getByRole('button', { name: /The Long Quay/, pressed: true })).toBeTruthy();
    await user.click(sheet().getByRole('button', { name: 'Move on' }));
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Places' })).toBeNull());
    expect(await where()).toEqual({ wren: 'place:long-quay', reed: 'place:long-quay', ash: null });
  });

  // Purpose (twn-57): a picked circle goes alone; another player's circle can't be picked; the pick ends with the move.
  it('moves only the character whose circle is picked', async () => {
    await end();
    await eye(QUAY, true);
    await eye(LOFT, true);
    await go(['wren', 'reed', 'ash'], 'place:net-loft');
    const user = await open('player');
    await user.click(await button('Places'));
    const loft = within(row('The Net Loft') as HTMLElement);
    expect(loft.getByRole('img', { name: 'Ash' })).toBeTruthy();
    expect(loft.queryByRole('button', { name: 'Ash' })).toBeNull();
    await user.click(loft.getByRole('button', { name: 'Reed' }));
    expect(loft.getByRole('button', { name: 'Reed' }).getAttribute('aria-pressed')).toBe('true');
    await user.click(sheet().getByRole('button', { name: /The Long Quay/ }));
    await user.click(sheet().getByRole('button', { name: 'Move on' }));
    await waitFor(async () => expect(await where()).toEqual({ wren: 'place:net-loft', reed: 'place:long-quay', ash: 'place:net-loft' }));
    await user.click(await button('Places'));
    await waitFor(() => expect(within(row('The Long Quay') as HTMLElement).getByRole('button', { name: 'Reed' }).getAttribute('aria-pressed')).toBe('false'));
  });

  // Purpose (L15, hard rule 5): the GM shuts the eye of the picked place while the list is open: its line goes, and Move on asks again.
  it('drops a place that the GM shuts', async () => {
    await end();
    await eye(QUAY, true);
    await eye(LOFT, true);
    const user = await open('player');
    await user.click(await button('Places'));
    await user.click(sheet().getByRole('button', { name: /The Long Quay/ }));
    await act(() => eye(QUAY, false));
    await waitFor(() => expect(lines()).toEqual(['The Net Loft']));
    expect(document.body.innerHTML).not.toContain('Long Quay');
    await user.click(sheet().getByRole('button', { name: 'Move on' }));
    expect(await screen.findByText(PICK_FIRST)).toBeTruthy();
  });

  // Purpose: everybody who would go is there already: it says so, and nothing is written.
  it('says that they are there already', async () => {
    await end();
    await eye(LOFT, true);
    await go(['wren', 'reed'], 'place:net-loft');
    const user = await open('player');
    const before = world.tables.character_settlements.length;
    await user.click(await button('Places'));
    await user.click(sheet().getByRole('button', { name: /The Net Loft/ }));
    await user.click(sheet().getByRole('button', { name: 'Move on' }));
    expect(await screen.findByText('They are there already.')).toBeTruthy();
    expect(world.tables.character_settlements).toHaveLength(before);
  });

  // Purpose: on an expedition the party moves as one, so Move on says whom to ask.
  it('says that the party moves together on an expedition', async () => {
    // The first place shown opens the town to the group (#2098).
    await showInTown(world, gm.id, campaign, [{ key: 'place:net-loft', name: LOFT.name, group: 'shop' }]);
    const user = await open('player');
    await user.click(await button('Places'));
    await user.click(sheet().getByRole('button', { name: /The Net Loft/ }));
    await user.click(sheet().getByRole('button', { name: 'Move on' }));
    expect(await screen.findByText(TOGETHER.title)).toBeTruthy();
  });
});

describe('a player’s big map', () => {
  // Purpose (M119): the picture failed, and its key and Move on still work.
  it('moves by the key when the picture failed', async () => {
    addMap();
    await end();
    await keyEye(true);
    const user = await open('player');
    await user.click(await button(/The map’s picture couldn’t load/));
    const map = sheet(/The map$/);
    expect(map.getByRole('button', { name: 'Try again' })).toBeTruthy();
    expect(lines()).toEqual(['The Net Loft', 'The Long Quay']);
    await user.click(map.getByRole('button', { name: /The Net Loft/ }));
    await user.click(map.getByRole('button', { name: 'Move on' }));
    await waitFor(async () => expect(await where()).toEqual({ wren: 'place:net-loft', reed: 'place:net-loft', ash: null }));
  });

  // Purpose (the last review, 25): the read of the places on the map failed: the foot says so, Move on stays, and Try again
  // reads them.
  it('says that the places could not be read, and reads them again', async () => {
    addMap();
    await end();
    await keyEye(true);
    const rpc = world.db.rpc.bind(world.db) as (name: string, args?: unknown) => unknown;
    let fails = true;
    let reads = 0;
    Object.assign(world.db, {
      rpc: (name: string, args?: unknown) => {
        if (name === 'town_spots_for_players') reads += 1;
        return fails && name === 'town_spots_for_players' ? Promise.resolve({ data: null, error: { message: 'no answer' } }) : rpc(name, args);
      },
    });
    const user = await open('player');
    await user.click(await button(/The map’s picture couldn’t load/));
    const words = 'Couldn’t read the places on the map. Check your connection and try again.';
    const foot = (await sheet(/The map$/).findByText(words)).closest<HTMLElement>('.not-read')!;
    expect(sheet(/The map$/).getByRole('button', { name: 'Move on' })).toBeTruthy();
    fails = false;
    const before = reads;
    await user.click(within(foot).getByRole('button', { name: 'Try again' }));
    await waitFor(() => expect(sheet(/The map$/).queryByText(words)).toBeNull());
    await waitFor(() => expect(reads).toBe(before + 1));
  });

  // Purpose (M111): the key's eye shut, no line stands beside the map, not even of a place named by its own eye.
  it('has no key while its eye is shut', async () => {
    addMap();
    await end();
    await eye(LOFT, true);
    const user = await open('player');
    await user.click(await button(/The map’s picture couldn’t load/));
    expect(lines()).toEqual([]);
    expect(screen.queryByRole('region', { name: 'Key' })).toBeNull();
    expect(sheet(/The map$/).getByRole('button', { name: 'Move on' })).toBeTruthy();
  });
});

describe('the GM’s map and Places', () => {
  // Purpose (twn-57, wins over M54): a tap opens the place's page and moves nobody; no Move on stands there.
  it('opens the place that is tapped, and moves nobody', async () => {
    addMap();
    await end();
    const user = await open('gm');
    await user.click(await button(/The map’s picture couldn’t load/));
    expect(sheet(/The map$/).queryByRole('button', { name: 'Move on' })).toBeNull();
    await user.click(sheet(/The map$/).getByRole('button', { name: /The Long Quay/ }));
    expect(await screen.findByText('Ropes and tar.')).toBeTruthy();
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(await where()).toEqual({ wren: null, reed: null, ash: null });
  });

  // Purpose (#2842; Francis, 2 Jan 2027): with the map's eye open and nothing of the town open to the players, the GM reads
  // that they have no map yet. The words go once a row is shown, and do not stand while the eye is closed. One player who may
  // read nothing here (the first by name left the campaign) does not speak for the others.
  it.each([['', false], [', with one who left the campaign', true]])('says that players have no map until a paragraph of the town is shown%s', async (_who, left) => {
    if (left) world.tables.members = world.tables.members.filter((m) => m.user_id !== people.ash.user);
    addMap();
    const streets = { campaignId: campaign, placeId: String(placeRow('reedmouth').id), group: 1, rowId: 'streets' };
    await asGm(hideBookRow, streets);
    await end();
    const user = await open('gm');
    await user.click(await button(/The map’s picture couldn’t load/));
    expect(await screen.findByText(MAP_NOT_HELD)).toBeTruthy();
    await act(() => asGm(showBookRow, streets));
    await waitFor(() => expect(screen.queryByText(MAP_NOT_HELD)).toBeNull());
    await act(() => asGm(hideBookRow, streets));
    expect(await screen.findByText(MAP_NOT_HELD)).toBeTruthy();
    await user.click(screen.getByRole('switch', { name: MAP_EYE_LABEL }));
    await waitFor(() => expect(screen.queryByText(MAP_NOT_HELD)).toBeNull());
  });

  // Purpose: the key's eye opens the names for players, and shuts them.
  it('opens and shuts the key’s eye', async () => {
    addMap();
    await end();
    const user = await open('gm');
    await user.click(await button(/The map’s picture couldn’t load/));
    const names = await screen.findByRole('switch', { name: KEY_EYE_LABEL });
    expect(names.getAttribute('aria-checked')).toBe('false');
    await user.click(names);
    await waitFor(() => expect(placeRow('reedmouth').key_shown).toBe(true));
    await waitFor(() => expect(screen.getByRole('switch', { name: KEY_EYE_LABEL }).getAttribute('aria-checked')).toBe('true'));
    await user.click(screen.getByRole('switch', { name: KEY_EYE_LABEL }));
    await waitFor(() => expect(placeRow('reedmouth').key_shown).toBe(false));
  });

  // Purpose (M108): each row of Places has its eye, which names that place alone, and a shop is kept as a shop.
  it('opens the eye of one row in Places', async () => {
    await end();
    const user = await open('gm');
    await user.click(await button('Places'));
    await user.click(await screen.findByRole('switch', { name: 'Show players: The Net Loft' }));
    await waitFor(() => expect(placeRow('reedmouth').town).toMatchObject({ 'place:net-loft': { shown: true } }));
    expect(Object.keys(placeRow('reedmouth').town as object)).toEqual(['place:net-loft']);
    await waitFor(() => expect(screen.getByRole('switch', { name: 'Show players: The Net Loft' }).getAttribute('aria-checked')).toBe('true'));
    expect(screen.getByRole('switch', { name: 'Show players: The Long Quay' }).getAttribute('aria-checked')).toBe('false');
    expect(sheet().getByRole('button', { name: /The Net Loft/ })).toBeTruthy();
  });

  // Purpose (the last review, 18): a second tap before the first is answered counts, and so does a tap on another eye: the
  // last tap on each is what stays.
  it('keeps the last tap on each eye, however quick', async () => {
    await end();
    const user = await open('gm');
    await user.click(await button('Places'));
    const loft = await screen.findByRole('switch', { name: 'Show players: The Net Loft' });
    act(() => {
      loft.click();
      screen.getByRole('switch', { name: 'Show players: The Long Quay' }).click();
      loft.click();
    });
    await waitFor(() => expect(placeRow('reedmouth').town).toMatchObject({ 'place:long-quay': { shown: true } }));
    await waitFor(() => expect(screen.getByRole('switch', { name: 'Show players: The Long Quay' }).getAttribute('aria-checked')).toBe('true'));
    await waitFor(() => expect((placeRow('reedmouth').town as Record<string, { shown: boolean }>)['place:net-loft']?.shown ?? false).toBe(false));
    expect(screen.getByRole('switch', { name: 'Show players: The Net Loft' }).getAttribute('aria-checked')).toBe('false');
    expect(screen.queryAllByRole('dialog')).toHaveLength(1);
  });

  // Purpose (the last review, 18): the read of the eyes gets no answer: Places says so in place of rows with no eye, and
  // Try again brings the eyes.
  it('says that the eyes could not be read, and reads them again', async () => {
    await end();
    let fails = false;
    const from = world.db.from.bind(world.db) as (table: string) => { select: (...columns: unknown[]) => unknown };
    const user = await open('gm');
    fails = true;
    Object.assign(world.db, {
      from: (table: string) => {
        if (!fails || table !== 'places') return from(table);
        const none: Record<string, unknown> = {};
        const answer = Promise.resolve({ data: null, error: { message: 'no answer' } });
        for (const step of ['select', 'eq', 'in', 'order', 'limit', 'maybeSingle', 'single']) none[step] = () => none;
        none.then = answer.then.bind(answer);
        return none;
      },
    });
    await user.click(await button('Places'));
    expect(await sheet().findByText('Couldn’t read what the players see. Check your connection and try again.')).toBeTruthy();
    expect(sheet().queryAllByRole('switch')).toEqual([]);
    fails = false;
    await user.click(sheet().getByRole('button', { name: 'Try again' }));
    expect(await screen.findByRole('switch', { name: 'Show players: The Net Loft' })).toBeTruthy();
    expect(sheet().queryByText(/Couldn’t read/)).toBeNull();
  });

  // Purpose (#2098): on an expedition the first name opened in Places opens the town to the party, and says so with an
  // Undo that shuts both; a shop has its own row in the campaign then, which an ask at it needs.
  it('opens the town to the party with the first name', async () => {
    world.tables.library_entries.push({ id: 'entry-nets', pack_id: 'pack-reed', kind: 'shop', pack_entry_id: 'nets', name: 'Nets', data: { id: 'nets', name: 'Nets', locationId: 'net-loft' } });
    const user = await open('gm');
    const visit = () => world.tables.group_places.find((v) => v.place_id === placeRow('reedmouth').id && !v.undone)!;
    expect(visit().town_shown_at ?? null).toBeNull();
    await user.click(await button('Places'));
    await user.click(await screen.findByRole('switch', { name: 'Show players: The Net Loft' }));
    await screen.findByText('Shown: Reedmouth and The Net Loft');
    expect(visit().town_shown_at).toBeTruthy();
    expect(placeRow('net-loft')).toBeTruthy();
    await user.click(screen.getByRole('button', { name: 'Undo' }));
    await waitFor(() => expect(visit().town_shown_at ?? null).toBeNull());
    await waitFor(() => expect(screen.getByRole('switch', { name: 'Show players: The Net Loft' }).getAttribute('aria-checked')).toBe('false'));
  });
});

describe('"Move all here"', () => {
  const openLoft = async (user: ReturnType<typeof userEvent.setup>) => {
    await user.click(await button('Places'));
    await user.click(sheet().getByRole('button', { name: /The Net Loft/ }));
    await screen.findByText('Nets hang from every beam.');
  };

  // Purpose (twn-65, M139): one circle picked goes alone; then the button takes the rest; with everybody there the row is gone.
  it('moves the picked one, then all, and goes when everybody is there', async () => {
    await end();
    const user = await open('gm');
    await openLoft(user);
    const elsewhere = () => within(screen.getByRole('group', { name: 'Elsewhere in the town' }));
    expect(elsewhere().getAllByRole('button').map((b) => b.getAttribute('aria-label')).sort()).toEqual(['Ash', 'Reed', 'Wren']);
    expect(screen.getByRole('button', { name: 'Move all here' })).toBeTruthy();
    await user.click(elsewhere().getByRole('button', { name: 'Ash' }));
    await user.click(screen.getByRole('button', { name: 'Move 1 here' }));
    await waitFor(async () => expect(await where()).toEqual({ wren: null, reed: null, ash: 'place:net-loft' }));
    await user.click(await button('Move all here'));
    await waitFor(async () => expect(await where()).toEqual({ wren: 'place:net-loft', reed: 'place:net-loft', ash: 'place:net-loft' }));
    await waitFor(() => expect(screen.queryByRole('group', { name: 'Elsewhere in the town' })).toBeNull());
    expect(screen.queryByRole('button', { name: /here$/ })).toBeNull();
  });

  // Purpose (M139): circles picked on one page of the town stay picked on the next.
  it('keeps a pick from one place to another', async () => {
    await end();
    const user = await open('gm');
    await openLoft(user);
    await user.click(screen.getByRole('button', { name: 'Wren' }));
    await user.click(await button('Places'));
    await user.click(sheet().getByRole('button', { name: /The Long Quay/ }));
    await screen.findByText('Ropes and tar.');
    expect(screen.getByRole('button', { name: 'Move 1 here' })).toBeTruthy();
  });

  // Purpose: on an expedition the party goes as one: the circles are no taps, and the button moves the party's place.
  it('takes the whole party on an expedition', async () => {
    const user = await open('gm');
    await openLoft(user);
    const group = within(screen.getByRole('group', { name: 'Elsewhere in the town' }));
    expect(group.queryAllByRole('button')).toEqual([]);
    expect(group.getAllByRole('img').length).toBeGreaterThanOrEqual(3);
    await user.click(await button('Move all here'));
    await waitFor(() => expect(world.tables.group_places.some((visit) => visit.place_id === placeRow('net-loft')?.id && !visit.undone)).toBe(true));
    await waitFor(() => expect(screen.queryByRole('button', { name: 'Move all here' })).toBeNull());
    expect(world.tables.character_settlements).toEqual([]);
  });
});
