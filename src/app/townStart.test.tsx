// @vitest-environment jsdom
// Start expedition from a town, and a player's suggestion of a place (#2254, #2255; docs/specs/town.md, TWN14; mockups M70
// to M74 and M137, approved 2026-12-28; the tree of places in place of M70's columns, Francis, 2026-12-29), in the whole
// app and alone, on the stand-in database. Invented places and people only (hard rule 2). In plain words:
//   * the GM: the menu's row opens the town's sheet; everybody goes at first; one who is not picked stays in the town;
//   * nobody picked, no place, a typed place with Fast travel, offline: Start says why and changes nothing;
//   * Fast travel moves the clock by the days and puts the party at the place, with one Undo;
//   * the way of exploring is asked only where the pack marks none;
//   * a player: the tree has the places their group has been at and no other; Suggest sends one to the GM, and the GM's
//     line opens Start expedition with that place picked.
import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { runCommand, type CurrentUser } from '../core/commands.ts';
import { forgetFileLinks } from '../core/files.ts';
import { forgetPackPlaces, setPlace } from '../modules/expedition/placePlay.ts';
import { endExpedition, loadScene } from '../modules/expedition/play.ts';
import { timeOption } from '../testing/depart.ts';
import { createFakeDb, type FakeWorld } from '../testing/fakeDb.ts';
import { ToastHost } from '../ui/ToastHost.tsx';
import { rowNamed } from '../testing/pickPlace.ts';
import { Root } from './App.tsx';
import { forgetCampaignSetting } from './campaignSetting.ts';
import { createAppRegistry } from './commandRegistry.ts';
import { TownSuggestPlace } from './TownSuggestPlace.tsx';

vi.mock('./services.ts', async () => {
  const { createAppRegistry } = await import('./commandRegistry.ts');
  return { db: null, missingSettings: [], registry: createAppRegistry() };
});

const registry = createAppRegistry();
let world: FakeWorld;
let gmId: string;
let campaign: string;
let sam: string;
let wren: string;
let ash: string;

const MARSH = { id: 'marsh', name: 'The Low Marsh', type: 'region' };
const TOWN = { id: 'reedmouth', name: 'Reedmouth', type: 'area', parentId: 'marsh', settlement: { size: 'small town' }, gm: { text: { blocks: [{ id: 'streets', p: 'Mud streets and reed roofs.' }] } } };
const HUT = { id: 'heron-hut', name: 'Heron Hut', type: 'location', parentId: 'marsh' };
const BARROW = { id: 'barrow', name: 'The Eel Barrow', type: 'location', parentId: 'marsh', exploration: 'dungeon' };
const CROSS = { id: 'cross', name: 'Reed Cross', type: 'area', parentId: 'marsh', settlement: { size: 'hamlet' } };
const PLACES = [MARSH, TOWN, HUT, BARROW, CROSS];

const gm = () => ({ id: gmId, roles: { [campaign]: 'gm' } }) as CurrentUser;
const visit = async (data: { id: string; name: string }) => {
  const moved = await runCommand(registry, world.db, gm(), setPlace, { campaignId: campaign, group: 1, name: '', packEntry: { packId: 'pack-reed', packEntryId: data.id, name: data.name, data } });
  if (!moved.ok) throw new Error(moved.message);
};

beforeEach(async () => {
  world = createFakeDb();
  forgetFileLinks();
  forgetCampaignSetting();
  forgetPackPlaces();
  sessionStorage.clear();
  localStorage.clear();
  window.history.replaceState(null, '', '/');
  gmId = world.addPerson('priya@lantern.example', 'Priya');
  sam = world.addPerson('sam@lantern.example', 'Sam');
  const jo = world.addPerson('jo@lantern.example', 'Jo');
  campaign = world.addCampaign('The Ash Barrows', gmId);
  wren = world.addCharacter(campaign, 'Wren', { ownerId: sam });
  ash = world.addCharacter(campaign, 'Ash', { ownerId: jo });
  world.addMember(campaign, sam, 'player', wren);
  world.addMember(campaign, jo, 'player', ash);
  world.signInAs(gmId);
  Object.assign(world.tables.campaigns.find((c) => c.id === campaign)!, { mode: 'adventure' });
  world.tables.packs.push({ id: 'pack-reed', owner_user_id: gmId, campaign_id: null, name: 'The Reed Marches', kind: 'setting', version: '1', format_version: 4, source: '', notes: '', extra_meta: {}, updated_at: '2026-10-18T12:00:00Z' });
  world.tables.campaign_packs.push({ id: 'cp-reed', campaign_id: campaign, pack_id: 'pack-reed', pack_name: 'The Reed Marches', option_choices: {}, overrides: {}, priority: 1 });
  for (const data of PLACES) world.tables.library_entries.push({ id: `entry-${data.id}`, pack_id: 'pack-reed', kind: 'location', pack_entry_id: data.id, name: data.name, data });
  await world.db.rpc('start_session' as never, { campaign } as never);
  await world.db.rpc('start_expedition' as never, { campaign, mode_id: 'dungeon' } as never);
  await visit(HUT);
  await visit(TOWN);
  const { expedition } = (await loadScene(world.db, campaign))!;
  const ended = await runCommand(registry, world.db, gm(), endExpedition, { campaignId: campaign, expedition: expedition! });
  if (!ended.ok) throw new Error(ended.message);
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

type User = ReturnType<typeof userEvent.setup>;
const trips = () => world.tables.expeditions.filter((e) => e.campaign_id === campaign && !e.undone && e.ended_at === null);
const trip = () => trips().at(-1);
const clock = () => Number(world.tables.campaign_clocks.find((c) => c.campaign_id === campaign)!.seconds);
const stands = () => {
  const at = world.tables.group_places.filter((g) => !g.undone && !g.moved_on && g.expedition_id === trip()?.id).at(-1);
  return world.tables.places.find((p) => p.id === at?.place_id)?.name;
};

async function openScene(): Promise<User> {
  const user = userEvent.setup();
  render(<Root db={world.db} />);
  await user.click(await screen.findByRole('button', { name: /The Ash Barrows/ }));
  await screen.findByRole('heading', { name: 'Reedmouth', level: 2 });
  return user;
}
async function openSheet() {
  const user = await openScene();
  await timeOption(user, 'Start expedition');
  const sheet = within(await screen.findByRole('dialog', { name: 'Start expedition' }));
  await sheet.findByRole('region', { name: 'The Low Marsh' });
  const start = () => user.click(sheet.getByRole('button', { name: 'Start' }));
  const pick = (name: string) => user.click(within(sheet.getByRole('region', { name: 'The Low Marsh' })).getByRole('button', { name: rowNamed(name) }));
  return { user, sheet, start, pick };
}

describe('Start expedition from a town', () => {
  // Purpose: it opens on the places round the town, everybody is picked, and no place is.
  it('opens on the places round the town, with everybody going and no place picked', async () => {
    const { sheet } = await openSheet();
    expect(within(sheet.getByRole('navigation')).getAllByRole('button').map((b) => b.textContent)).toEqual(['World']);
    expect(sheet.getByRole('button', { name: /^Reedmouth Small town Party here/ })).toBeTruthy();
    const who = within(sheet.getByRole('group', { name: 'Who goes' })).getAllByRole('button');
    expect(who.map((b) => [b.getAttribute('aria-label'), b.getAttribute('aria-pressed')])).toEqual([['Ash', 'true'], ['Wren', 'true']]);
    expect(sheet.queryByRole('group', { name: 'Way of exploring' })).toBeNull();
    expect(sheet.queryByRole('searchbox')).toBeNull();
    // Recently visited leaves out the town itself.
    expect(within(sheet.getByRole('region', { name: 'Recently visited' })).getAllByRole('button').map((b) => b.getAttribute('aria-pressed'))).toEqual(['false']);
  });

  // Purpose: the place a player suggested is found, picked and in the open level, also when many places are newer.
  it('opens on a suggested place that is not among the newest', async () => {
    const hut = world.tables.places.find((p) => p.name === 'Heron Hut')!;
    hut.updated_at = '2020-01-01T00:00:00Z';
    for (let i = 0; i < 12; i += 1) world.tables.places.push({ ...hut, id: `old-${i}`, name: `Old mill ${i}`, pack_id: null, pack_entry_id: null, updated_at: `2026-10-01T00:00:${10 + i}Z` });
    world.signInAs(sam);
    const sent = await world.db.rpc('send_scene_suggestion' as never, { actor: wren, what: { kind: 'travel', place: hut.id } } as never);
    expect((sent as { error: unknown }).error).toBeNull();
    world.signInAs(gmId);
    const user = await openScene();
    await user.click(await screen.findByRole('button', { name: 'Party will travel to Heron Hut.' }));
    const sheet = within(await screen.findByRole('dialog', { name: 'Start expedition' }));
    expect(await within(await sheet.findByRole('region', { name: 'The Low Marsh' })).findByRole('button', { name: rowNamed('Heron Hut'), pressed: true })).toBeTruthy();
  });

  // Purpose: who is not picked stays in the town, and the party that left is without them.
  it('starts with those picked, and the other stays', async () => {
    const { user, sheet, start, pick } = await openSheet();
    await pick('Heron Hut');
    expect(await sheet.findByRole('group', { name: 'Way of exploring' })).toBeTruthy();
    await user.click(sheet.getByRole('button', { name: 'Ash' }));
    await start();
    await waitFor(() => expect(trip()).toBeTruthy());
    await waitFor(() => expect(stands()).toBe('Heron Hut'));
    expect(trip()!.who_went).toEqual([wren]);
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Start expedition' })).toBeNull());
  });

  // Purpose (hard rule 10): each thing that is missing is said at Start, the place first, and nothing is sent.
  it('says what is missing, and changes nothing', async () => {
    const { user, sheet, start, pick } = await openSheet();
    const says = async (words: string) => {
      await start();
      expect(await screen.findByText(words)).toBeTruthy();
      await user.keyboard('{Escape}');
      await waitFor(() => expect(screen.queryByText(words)).toBeNull());
    };
    await says('Pick a Location first');
    await user.click(sheet.getByRole('button', { name: 'New place' }));
    await says('Pick a Location first');
    await user.type(sheet.getByLabelText('New place'), 'The Old Weir');
    await user.click(sheet.getByRole('switch', { name: 'Fast travel' }));
    await says('Pick a listed place');
    await pick('Heron Hut');
    await user.click(sheet.getByRole('button', { name: 'Ash' }));
    await user.click(sheet.getByRole('button', { name: 'Wren' }));
    await says('Nobody goes yet');
    await user.click(sheet.getByRole('button', { name: 'Wren' }));
    vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false);
    window.dispatchEvent(new Event('offline'));
    await says('You’re offline. Try again when you’re back.');
    expect(trip()).toBeUndefined();
  });

  // Purpose (scn-9, twn-39): a place that the pack marks has no row; one without a mark has the four, by their names alone.
  it('asks for the way of exploring only where the pack marks none', async () => {
    const { sheet, pick } = await openSheet();
    await pick('Heron Hut');
    const row = within(await sheet.findByRole('group', { name: 'Way of exploring' }));
    expect(row.getAllByRole('button').map((b) => b.textContent)).toEqual(['Dungeon', 'Point to point', 'Wilderness', 'Waterborne']);
    expect(sheet.queryByText('Way of exploring')).toBeNull();
    await pick('The Eel Barrow');
    await waitFor(() => expect(sheet.queryByRole('group', { name: 'Way of exploring' })).toBeNull());
  });

  // Purpose (#2255): the clock moves by whole days of the setting, the party stands in the settlement, and one Undo takes both back.
  it('travels fast to a settlement, and one Undo takes it back', async () => {
    const { user, sheet, start, pick } = await openSheet();
    const before = clock();
    await pick('Reed Cross');
    await user.click(sheet.getByRole('switch', { name: 'Fast travel' }));
    expect(sheet.getByText('1 day')).toBeTruthy();
    await user.click(sheet.getByRole('button', { name: 'More Travel time' }));
    expect(sheet.getByText('2 days')).toBeTruthy();
    await start();
    await waitFor(() => expect(stands()).toBe('Reed Cross'));
    expect(clock() - before).toBe(2 * 86_400);
    await user.click(await screen.findByRole('button', { name: 'Undo' }));
    await waitFor(() => expect([trip(), clock()]).toEqual([undefined, before]));
  });

  // Purpose: a second tap while the answer is out starts nothing more.
  it('starts once for two taps', async () => {
    const { sheet, user, pick } = await openSheet();
    await pick('Heron Hut');
    await sheet.findByRole('group', { name: 'Way of exploring' });
    await user.dblClick(sheet.getByRole('button', { name: 'Start' }));
    await waitFor(() => expect(stands()).toBe('Heron Hut'));
    expect(trips()).toHaveLength(1);
  });
});

describe('a player’s suggestion of a place', () => {
  const townId = () => String(world.tables.places.find((p) => p.name === 'Reedmouth' && !p.undone)!.id);
  function openSuggest() {
    world.signInAs(sam);
    const onClose = vi.fn();
    render(
      <ToastHost>
        <TownSuggestPlace
          db={world.db}
          user={{ id: sam, roles: { [campaign]: 'player' } } as CurrentUser}
          campaignId={campaign}
          character={{ id: wren, campaignId: campaign, ownerType: 'user', ownerUserId: sam, approval: 'approved', archived: false }}
          group={1}
          townId={townId()}
          onClose={onClose}
        />
      </ToastHost>,
    );
    return { user: userEvent.setup(), onClose, sheet: within(screen.getByRole('dialog', { name: 'Suggest a place' })) };
  }

  // Purpose (L12): what the group has not been at is not in the sheet by any word, and nothing there takes a typed name.
  it('has the places the group has been at, and nothing of any other', async () => {
    const { sheet } = openSuggest();
    expect(await sheet.findByRole('button', { name: 'Heron Hut' })).toBeTruthy();
    for (const name of ['The Eel Barrow', 'Reed Cross']) expect(document.body.textContent).not.toContain(name);
    for (const role of ['textbox', 'searchbox', 'switch', 'group']) expect(sheet.queryByRole(role)).toBeNull();
  });

  // Purpose: Suggest needs a pick; then it goes to the GM, whose line opens Start expedition with that place picked.
  it('goes to the GM, whose line opens Start expedition on it', async () => {
    const { user, sheet, onClose } = openSuggest();
    await user.click(await sheet.findByRole('button', { name: 'Suggest' }));
    expect(await screen.findByText('Pick a place first')).toBeTruthy();
    expect(world.tables.scene_suggestions ?? []).toHaveLength(0);
    await user.keyboard('{Escape}');
    await user.click(await sheet.findByRole('button', { name: 'Heron Hut' }));
    await user.click(sheet.getByRole('button', { name: 'Suggest' }));
    expect(await screen.findByText('Sent to the GM')).toBeTruthy();
    expect(onClose).toHaveBeenCalledOnce();
    cleanup();

    world.signInAs(gmId);
    const gmUser = await openScene();
    await gmUser.click(await screen.findByRole('button', { name: 'Party will travel to Heron Hut.' }));
    const start = within(await screen.findByRole('dialog', { name: 'Start expedition' }));
    expect(await within(await start.findByRole('region', { name: 'The Low Marsh' })).findByRole('button', { name: rowNamed('Heron Hut'), pressed: true })).toBeTruthy();
    expect(trip()).toBeUndefined();
  });

  // Purpose: a read that failed says so, and Try again reads it.
  it('says that the places could not be read, and reads them again', async () => {
    const rpc = world.db.rpc.bind(world.db) as (name: string, args?: unknown) => unknown;
    let fails = true;
    Object.assign(world.db, { rpc: (name: string, args?: unknown) => (fails && name === 'places_to_suggest' ? Promise.resolve({ data: null, error: { message: 'no answer' } }) : rpc(name, args)) });
    const { user, sheet } = openSuggest();
    expect(await sheet.findByText(/The places couldn't be read/)).toBeTruthy();
    fails = false;
    await user.click(sheet.getByRole('button', { name: 'Try again' }));
    expect(await sheet.findByRole('button', { name: 'Heron Hut' })).toBeTruthy();
  });
});
