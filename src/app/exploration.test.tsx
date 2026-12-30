// @vitest-environment jsdom
// The way of exploring, set by the GM from the ⋯ menu (#1680; scene-build SB1, SB2; scn-12; page 97, 97-G46 and 97-G47,
// approved 2026-12-21), in the whole app on the stand-in database. Invented places and words only (hard rule 2). In plain
// words:
//   * the row stands last in ⋯ during an expedition, also where the pack marks the way, the way as it is beside it, and
//     opens four choices, the one now chosen;
//   * Point to point (#2296) is the expedition's method: its tap changes that alone, and from it another choice changes the
//     method and the place's way in one request, or says what was not changed; a split party has the three ways alone;
//   * one tap sets the way and closes the pop-up, with no toast; the page's own tiles follow it at once;
//   * the pack's own way ends the GM's choice; the way it already is writes nothing; Undo in the log puts it back;
//   * in a split party it is the place of the group shown;
//   * with no expedition under way, no place yet, or the way not read, the tap says why;
//   * the switch Outdoors (#2432) stands under the ways where the campaign has weather rules, and marks the place.
// And the day's budget where the GM chose Dungeon: the weather does not count (`travelAsExplored`).
import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { runCommand } from '../core/commands.ts';
import { forgetPackPlaces, setPlace } from '../modules/expedition/placePlay.ts';
import { METHOD_NOT_CHANGED } from '../modules/expedition/exploration.ts';
import { POINT_TO_POINT_ID } from '../modules/expedition/modes.ts';
import type { WayOfExploring } from '../modules/expedition/wayOfExploring.ts';
import { createFakeDb, type FakeWorld } from '../testing/fakeDb.ts';
import { undoNewestFromLog } from '../testing/logUndo.ts';
import { stepTable, type StepTable } from '../testing/stepWorlds.ts';
import { Root } from './App.tsx';
import { forgetCampaignSetting } from './campaignSetting.ts';
import { createAppRegistry } from './commandRegistry.ts';
import { Exploration, NO_WAY_YET } from './Exploration.tsx';
import { ExploringOffer, GmScenePageProvider, useGmScenePage } from './gmScenePageNow.tsx';
import { travelAsExplored, type TravelView } from './travelView.ts';

vi.mock('./services.ts', async () => {
  const { createAppRegistry } = await import('./commandRegistry.ts');
  return { db: null, missingSettings: [], registry: createAppRegistry() };
});

/** Whether the read of the places a place sits in fails. */
const chain = vi.hoisted(() => ({ fails: false }));
vi.mock('../modules/expedition/placeRules.ts', async (load) => {
  const real = await load<typeof import('../modules/expedition/placeRules.ts')>();
  return { ...real, loadPlaceChain: (...asked: Parameters<typeof real.loadPlaceChain>) => (chain.fails ? Promise.resolve(null) : real.loadPlaceChain(...asked)) };
});

const registry = createAppRegistry();
let world: FakeWorld;
beforeEach(() => {
  world = createFakeDb();
  chain.fails = false;
  forgetCampaignSetting();
  forgetPackPlaces();
  localStorage.clear();
  sessionStorage.clear();
});
afterEach(() => cleanup());

const PLACES = {
  hall: { id: 'gate-hall', name: 'Gate hall', type: 'location', exploration: 'dungeon' },
  marsh: { id: 'reed-bank', name: 'Reed bank', type: 'location', exploration: 'waterborne' },
};

/** The table, its setting stepped by turns and with weather for travel by the day, and two places the pack marks: a Dungeon and a Waterborne one. */
function table(split = false, weather = true): StepTable {
  const t = stepTable(world, { split });
  world.tables.packs.push({ id: 'pack-fen', owner_user_id: t.gm, campaign_id: null, name: 'Fen Rules', version: '1', kind: 'adventure', format_version: 4, source: '', notes: '', updated_at: '2026-10-18T12:00:00Z', extra_meta: {} });
  world.tables.campaign_packs.push({ id: 'link-fen', campaign_id: t.campaign, pack_id: 'pack-fen', pack_name: 'Fen Rules', option_choices: {}, overrides: {}, priority: 1 });
  const entry = (kind: string, data: { id: string; name: string } & Record<string, unknown>) => world.tables.library_entries.push({ id: `entry-${data.id}`, pack_id: 'pack-fen', kind, pack_entry_id: data.id, name: data.name, data });
  entry('rulesSet', {
    id: 'fen-rules',
    name: 'Fen rules',
    exploration: {
      modes: [
        { id: 'delve', name: 'Delving', forArea: 'dungeon', step: { value: 1, unit: 'turn' }, procedure: [], checks: [], movement: { kind: 'perStep', formula: 'speed', unit: 'ft' } },
        { id: 'trek', name: 'Trekking', step: { value: 1, unit: 'day' }, procedure: weather ? [{ id: 'sky', name: 'Sky', kind: 'roll', icon: 'weather' }] : [], checks: [] },
      ],
    },
  });
  for (const place of Object.values(PLACES)) entry('location', place);
  world.signInAs(t.gm);
  return t;
}

/** Sets out; `at` puts groups at their places. */
async function setOut(t: StepTable, at: Record<number, keyof typeof PLACES> = {}) {
  const started = await world.db.rpc('start_expedition', { campaign: t.campaign, mode_id: 'delve' });
  if (started.error) throw new Error(started.error.message);
  for (const [group, key] of Object.entries(at)) {
    const place = PLACES[key];
    const moved = await runCommand(registry, world.db, t.user, setPlace, { campaignId: t.campaign, group: Number(group), name: '', packEntry: { packId: 'pack-fen', packEntryId: place.id, name: place.name, data: place } });
    if (!moved.ok) throw new Error(moved.message);
  }
}

async function openScene() {
  render(<Root db={world.db} />);
  const user = userEvent.setup();
  await user.click(await screen.findByRole('button', { name: /The Ash Barrows/ }));
  await screen.findByRole('button', { name: 'Time options' });
  return user;
}
type User = Awaited<ReturnType<typeof openScene>>;

/** The ⋯ menu's row. */
async function row(user: User): Promise<HTMLElement> {
  await user.click(screen.getByRole('button', { name: 'Time options' }));
  return screen.findByRole('button', { name: /^Exploration(?! method)/ });
}
async function openWays(user: User, name = 'Exploration') {
  await user.click(await row(user));
  return within(await screen.findByRole('dialog', { name }));
}
const chosen = (ways: Awaited<ReturnType<typeof openWays>>) => ways.getAllByRole('button', { pressed: true }).map((b) => b.textContent);
const choices = () => world.tables.exploration_choices.map((c) => c.way as WayOfExploring | null);
/** Opens the ways once the page has read `way`, and leaves them open. */
async function waysAt(user: User, way: string, name?: string) {
  let ways = await openWays(user, name);
  await waitFor(async () => {
    if (chosen(ways)[0] === way) return;
    await user.click(ways.getByRole('button', { name: /^Close/ }));
    ways = await openWays(user, name);
    expect(chosen(ways)).toEqual([way]);
  });
  return ways;
}
/** Whether the page's top tiles are a dungeon's: Encounter with no Weather beside it (SB6). */
const dungeonTiles = () => screen.queryByRole('button', { name: 'Encounter' }) !== null && screen.queryByRole('button', { name: 'Weather' }) === null;

describe('the Exploration row (#1680)', () => {
  // Purpose (scn-12; 97-G46, 97-G47): the row stands where the pack marks the way; its pop-up has the four choices, the
  // pack's chosen; one tap on another sets it, closes the pop-up and says nothing else, and the page's tiles follow
  // (Weather, which a dungeon has not). The pack's own way then ends the choice, and the dungeon's tiles are back.
  it('sets another way than the pack’s in one tap, and the pack’s own way ends it', async () => {
    const t = table();
    await setOut(t, { 1: 'hall' });
    const user = await openScene();
    await waitFor(() => expect(dungeonTiles()).toBe(true));
    // The way as it is stands beside the row, the menu's last.
    const last = await row(user);
    expect(last.textContent).toMatch(/^Exploration\s*Dungeon$/);
    expect(last.parentElement!.lastElementChild).toBe(last);
    await user.keyboard('{Escape}');
    let ways = await waysAt(user, 'Dungeon');
    expect(within(ways.getByRole('group', { name: 'Way of exploring' })).getAllByRole('button').map((b) => b.textContent)).toEqual(['Dungeon', 'Point to point', 'Wilderness', 'Waterborne']);
    await user.click(ways.getByRole('button', { name: 'Wilderness' }));
    expect(screen.queryByRole('dialog')).toBeNull();
    await waitFor(() => expect(dungeonTiles()).toBe(false));
    expect(choices()).toEqual(['wilderness']);
    expect(document.querySelector('.toast')).toBeNull();

    ways = await waysAt(user, 'Wilderness');
    await user.click(ways.getByRole('button', { name: 'Dungeon' }));
    await waitFor(() => expect(dungeonTiles()).toBe(true));
    expect(choices()).toEqual([null]);
  });

  // Purpose: a tap on the way it already is closes the pop-up and writes nothing: no row, no line in the log.
  it('writes nothing for the way it already is', async () => {
    const t = table();
    await setOut(t, { 1: 'hall' });
    const user = await openScene();
    const ways = await waysAt(user, 'Dungeon');
    const before = world.tables.events.length;
    await user.click(ways.getByRole('button', { name: 'Dungeon' }));
    expect(screen.queryByRole('dialog')).toBeNull();
    expect([choices(), world.tables.events.length]).toEqual([[], before]);
  });

  const methodNow = () => world.tables.expeditions[0]!.mode;
  const lines = (type: string) => world.tables.events.filter((e) => e.type === type && !e.reverts_event_id);

  // Purpose (#2296): Point to point is the expedition's method: a tap changes that alone, the menu's row says it, and the
  // place's own way, which light, rest and an encounter's distance follow (SB1), stays. From it, another choice changes both in one request, and one Undo in the
  // log puts both back.
  it('changes the method alone for Point to point, and the method and the place’s way from it', async () => {
    const t = table();
    await setOut(t, { 1: 'hall' });
    const user = await openScene();
    await user.click((await waysAt(user, 'Dungeon')).getByRole('button', { name: 'Point to point' }));
    expect(screen.queryByRole('dialog')).toBeNull();
    await waitFor(() => expect(methodNow()).toBe(POINT_TO_POINT_ID));
    expect([choices(), lines('expedition.method').length]).toEqual([[], 1]);
    let ways = await waysAt(user, 'Point to point');
    expect(await world.db.rpc('group_exploration', { campaign: t.campaign })).toMatchObject({ data: [{ group_number: 1, way: 'dungeon' }] });
    await user.click(ways.getByRole('button', { name: /^Close/ }));
    expect((await row(user)).textContent).toMatch(/^Exploration\s*Point to point$/);
    await user.keyboard('{Escape}');

    ways = await waysAt(user, 'Point to point');
    await user.click(ways.getByRole('button', { name: 'Wilderness' }));
    await waitFor(() => expect(methodNow()).toBe('trek'));
    await waysAt(user, 'Wilderness');
    expect(choices()).toEqual(['wilderness']);
    expect(new Set(lines('exploration.choose').map((e) => e.request_id)).size).toBe(1);
    expect(document.querySelector('.toast')).toBeNull();
    expect((await undoNewestFromLog(world, t.user, t.campaign, 'exploration.choose')).ok).toBe(true);
    expect([methodNow(), world.tables.exploration_choices.every((c) => c.undone)]).toEqual([POINT_TO_POINT_ID, true]);
  });

  // Purpose (#2296; review): in a place that stands in a town, Wilderness from Point to point brings back the town's own
  // mode, by the part of the day, and not the setting's mode by the day. While the places it sits in couldn't be read the
  // tap says so and changes nothing, never a guess; the next tap reads them again.
  it('goes back to the town’s own mode from Point to point in a town, once the town is read', async () => {
    const t = table();
    const rules = world.tables.library_entries.find((e) => e.pack_entry_id === 'fen-rules')!.data as { exploration: { modes: object[] } };
    rules.exploration.modes.push({ id: 'market', name: 'Market day', step: { value: 1, unit: 'partOfDay' }, procedure: [], checks: [] });
    const town = { id: 'lantern-town', name: 'Lantern Town', type: 'location', settlement: { size: 'small', population: null } };
    world.tables.library_entries.push({ id: 'entry-lantern-town', pack_id: 'pack-fen', kind: 'location', pack_entry_id: town.id, name: town.name, data: town });
    Object.assign(world.tables.library_entries.find((e) => e.pack_entry_id === PLACES.marsh.id)!.data as object, { parentId: town.id });
    await setOut(t, { 1: 'marsh' });
    world.tables.expeditions[0]!.mode = POINT_TO_POINT_ID;
    chain.fails = true;
    const user = await openScene();
    await screen.findByRole('heading', { name: 'Reed bank' });
    await user.click(await row(user));
    const unread = await screen.findByRole('dialog', { name: NO_WAY_YET.notRead.title });
    chain.fails = false;
    await user.click(within(unread).getAllByRole('button')[0]!);
    await waitFor(async () => {
      await user.click(await row(user));
      expect(screen.queryByRole('dialog', { name: 'Exploration' })).not.toBeNull();
    });
    await user.click(within(screen.getByRole('dialog', { name: 'Exploration' })).getByRole('button', { name: 'Wilderness' }));
    await waitFor(() => expect(methodNow()).toBe('market'));
  });

  // Purpose (#2296): a half-done change is never left without a word: the place has its way, the method was refused.
  it('says so when the way changed and the method did not', async () => {
    const t = table();
    await setOut(t, { 1: 'hall' });
    const user = await openScene();
    await user.click((await waysAt(user, 'Dungeon')).getByRole('button', { name: 'Point to point' }));
    const ways = await waysAt(user, 'Point to point');
    const real = world.db.rpc.bind(world.db);
    const rpc = vi.spyOn(world.db, 'rpc').mockImplementation(((name: string, args: never) => (name === 'change_expedition_method' ? Promise.resolve({ data: null, error: { message: 'no answer' } }) : real(name as never, args))) as never);
    await user.click(ways.getByRole('button', { name: 'Wilderness' }));
    expect(await screen.findByText(METHOD_NOT_CHANGED)).toBeTruthy();
    expect([methodNow(), choices()]).toEqual([POINT_TO_POINT_ID, ['wilderness']]);
    rpc.mockRestore();
  });

  // Purpose (92-7): with no toast, the log's line has the Undo, and the page follows it back.
  it('is undone from the log', async () => {
    const t = table();
    await setOut(t, { 1: 'hall' });
    const user = await openScene();
    await user.click((await waysAt(user, 'Dungeon')).getByRole('button', { name: 'Waterborne' }));
    await waitFor(() => expect(dungeonTiles()).toBe(false));
    await user.click(screen.getByRole('button', { name: 'Menu' }));
    await user.click(await screen.findByRole('button', { name: 'Log' }));
    const log = within(await screen.findByRole('dialog', { name: 'Log' }));
    await user.click(await log.findByRole('button', { name: /^You set the way of exploring .*Waterborne/ }));
    await user.click(await log.findByRole('button', { name: /^Undo: You set the way of exploring/ }));
    await waitFor(() => expect(dungeonTiles()).toBe(true));
  });

  // Purpose (SB2, "A split party shows one group"): the way is the shown group's place's; the other group's stays. The
  // method is the whole party's, so Point to point is not offered, also while it is the method (#2296).
  it('is the shown group’s in a split party, with the three ways alone', async () => {
    const t = table(true);
    await setOut(t, { 1: 'hall', 2: 'marsh' });
    world.tables.expeditions[0]!.mode = POINT_TO_POINT_ID;
    const user = await openScene();
    await user.click(await screen.findByRole('button', { name: /^Group 2/ }));
    const ways = await waysAt(user, 'Waterborne', 'Exploration, Group 2');
    expect(within(ways.getByRole('group', { name: 'Way of exploring' })).getAllByRole('button').map((b) => b.textContent)).toEqual(['Dungeon', 'Wilderness', 'Waterborne']);
    await user.click(ways.getByRole('button', { name: 'Wilderness' }));
    await waysAt(user, 'Wilderness', 'Exploration, Group 2');
    await user.click(screen.getByRole('button', { name: /^Close/ }));
    await user.click(screen.getByRole('button', { name: /^Group 1/ }));
    await waysAt(user, 'Dungeon', 'Exploration, Group 1');
    expect([choices(), world.tables.expeditions[0]!.mode]).toEqual([['wilderness'], POINT_TO_POINT_ID]);
  });

  // Purpose (never a dead button): with no expedition, and with a party at no place yet, the row's tap says why.
  it('says why with no expedition under way, and with no place yet', async () => {
    const t = table();
    const user = await openScene();
    await user.click(await row(user));
    expect(await screen.findByRole('dialog', { name: NO_WAY_YET.noExpedition.title })).toBeTruthy();
    cleanup();
    await setOut(t);
    const again = await openScene();
    await waitFor(() => expect(screen.getByText('Where are we?')).toBeTruthy());
    await again.click(await row(again));
    expect(await screen.findByRole('dialog', { name: NO_WAY_YET.noPlace.title })).toBeTruthy();
  });

  // Purpose (review of #1680): while the group's way isn't read, the tap says so; no way is shown as the one in force.
  it('says the place isn’t read yet while the way is not known', async () => {
    const { user, campaign } = table();
    function Row() {
      const page = useGmScenePage();
      return <button onClick={() => page?.setExploringOpen(true)}>Open</button>;
    }
    render(
      <GmScenePageProvider>
        <ExploringOffer now={null} />
        <Row />
        <Exploration db={world.db} user={user} campaignId={campaign} />
      </GmScenePageProvider>,
    );
    await userEvent.setup().click(screen.getByRole('button', { name: 'Open' }));
    expect(await screen.findByRole('dialog', { name: NO_WAY_YET.notRead.title })).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Wilderness' })).toBeNull();
  });
});

describe('the switch Outdoors in the Exploration pop-up (#2432)', () => {
  /** The table whose rules have a weather table. */
  function weatherTable(split = false): StepTable {
    const t = table(split);
    const rules = world.tables.library_entries.find((e) => e.pack_entry_id === 'fen-rules')!.data as Record<string, unknown>;
    rules.weather = { tables: { any: 'fen-sky' } };
    world.tables.library_entries.push({ id: 'entry-fen-sky', pack_id: 'pack-fen', kind: 'table', pack_entry_id: 'fen-sky', name: 'Fen sky', data: { id: 'fen-sky', name: 'Fen sky', die: 'd6', rows: [{ min: 1, max: 6, result: 'Drizzle' }] } });
    return t;
  }
  const marks = () => world.tables.exploration_choices.map((c) => c.outdoors ?? null);
  const sky = () => screen.getByRole('switch', { name: 'Outdoors' });
  const isOn = () => sky().getAttribute('aria-checked') === 'true';
  const weatherTile = () => within(screen.getByRole('group', { name: 'The party now' })).queryByRole('button', { name: /weather/i });

  // Purpose (tsr-24; drawing B, Francis 2026-12-29): in a dungeon it is off; a tap turns it on at once, the pop-up stays,
  // the page's Weather tile comes behind it and the place stays a Dungeon. A second tap ends the mark, so the pack decides
  // again, and the tile goes. No toast.
  it('marks a dungeon place outdoors and back, with the pop-up open and the Weather tile following', async () => {
    const t = weatherTable();
    await setOut(t, { 1: 'hall' });
    const user = await openScene();
    await waysAt(user, 'Dungeon');
    expect([isOn(), weatherTile()]).toEqual([false, null]);
    await user.click(sky());
    expect(isOn()).toBe(true);
    await waitFor(() => expect(weatherTile()).not.toBeNull());
    expect([marks(), choices(), isOn()]).toEqual([[true], [null], true]);
    expect(chosen(within(screen.getByRole('dialog', { name: 'Exploration' })))).toEqual(['Dungeon']);

    await user.click(sky());
    expect(isOn()).toBe(false);
    await waitFor(() => expect(weatherTile()).toBeNull());
    expect([marks(), isOn()]).toEqual([[null], false]);
    expect(document.querySelector('.toast')).toBeNull();
  });

  // Purpose (#2432; Francis, 2026-12-28, "only for campaigns which have weather rules"): with no weather rules the pop-up
  // has the ways alone.
  it('is not there in a campaign with no weather rules', async () => {
    const t = table(false, false);
    await setOut(t, { 1: 'hall' });
    const user = await openScene();
    await waysAt(user, 'Dungeon');
    expect(screen.queryByRole('switch')).toBeNull();
  });

  // Purpose: it starts as the place is now, so a place on the water, and one the pack marks outdoors, starts on; off is a
  // mark indoors, and the log's Undo puts it back.
  it.each([['on the water', 'marsh', 'Waterborne'], ['marked outdoors by the pack', 'hall', 'Dungeon']] as const)('starts on at a place %s, and its mark is undone from the log', async (_where, place, way) => {
    const t = weatherTable();
    const hall = world.tables.library_entries.find((e) => e.pack_entry_id === PLACES.hall.id)!;
    hall.data = { ...PLACES.hall, outdoors: true };
    await setOut(t, { 1: place });
    const user = await openScene();
    await waysAt(user, way);
    await waitFor(() => expect(isOn()).toBe(true));
    await user.click(sky());
    await waitFor(() => expect(weatherTile()).toBeNull());
    expect([marks(), isOn()]).toEqual([[false], false]);
    expect((await undoNewestFromLog(world, t.user, t.campaign, 'exploration.outdoors')).ok).toBe(true);
    await waitFor(() => expect(isOn()).toBe(true));
  });

  // Purpose: a tap while the last one is still being saved says so and sends nothing; a refusal turns the switch back and
  // says why, at the switch; the Exploration pop-up is still there.
  it('says so while it saves, and turns back and says why when the mark is refused', async () => {
    const t = weatherTable();
    await setOut(t, { 1: 'hall' });
    const user = await openScene();
    await waysAt(user, 'Dungeon');
    const real = world.db.rpc.bind(world.db);
    let answer: (value: unknown) => void = () => undefined;
    const sent = vi.fn(() => new Promise((resolve) => (answer = resolve)));
    const rpc = vi.spyOn(world.db, 'rpc').mockImplementation(((name: string, args: never) => (name === 'mark_outdoors' ? sent() : real(name as never, args))) as never);
    await user.click(sky());
    expect(isOn()).toBe(true);
    await user.click(sky());
    await screen.findByText('Still saving…');
    expect([sent.mock.calls.length, isOn()]).toEqual([1, true]);
    answer({ data: null, error: { message: 'The harbour gave no answer.', code: 'XX000' } });
    await screen.findByText('The harbour gave no answer.');
    expect([isOn(), marks()]).toEqual([false, []]);
    expect(screen.getByRole('dialog', { name: 'Exploration' })).toBeTruthy();
    rpc.mockRestore();
  });

  // Purpose: in a split party it is the place of the group shown; the other group's place stays as it was.
  it('marks the shown group’s place alone in a split party', async () => {
    const t = weatherTable(true);
    await setOut(t, { 1: 'hall', 2: 'marsh' });
    const user = await openScene();
    await user.click(await screen.findByRole('button', { name: /^Group 2/ }));
    await waysAt(user, 'Waterborne', 'Exploration, Group 2');
    expect(isOn()).toBe(true);
    await user.click(sky());
    await waitFor(() => expect(marks()).toEqual([false]));
    const marsh = world.tables.group_places.find((g) => g.group_number === 2 && !g.moved_on)!.place_id;
    expect(world.tables.exploration_choices.map((c) => c.place_id)).toEqual([marsh]);
  });
});

describe('a day’s travel, as the party explores its place (#1680)', () => {
  // Purpose (SB1): a storm that costs leagues costs none where the GM chose Dungeon; in the wilds and on water it does.
  it('leaves the weather out in a Dungeon alone', () => {
    const storm = { storm: { travel: -2 } };
    const view = { mode: { id: 'trek', pace: 'day', weather: null }, rules: { weather: { tags: storm } }, tags: storm, weatherTags: ['storm'] } as unknown as TravelView;
    const read = (way: WayOfExploring | null) => {
      const { tags, weatherTags } = travelAsExplored(view, way);
      return [tags, weatherTags];
    };
    expect(read('dungeon')).toEqual([{}, []]);
    for (const way of ['wilderness', 'waterborne', null] as const) expect(read(way)).toEqual([storm, ['storm']]);
  });
});
