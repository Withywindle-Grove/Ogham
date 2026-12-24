// @vitest-environment jsdom
// The way of exploring, set by the GM from the ⋯ menu (#1680; scene-build SB1, SB2; scn-12; page 97, 97-G46 and 97-G47,
// approved 2026-12-21), in the whole app on the stand-in database. Invented places and words only (hard rule 2). In plain
// words:
//   * the row stands last in ⋯ during an expedition, also where the pack marks the way, the way as it is beside it, and
//     opens three ways, the one now chosen;
//   * one tap sets the way and closes the pop-up, with no toast; the page's own tiles follow it at once;
//   * the pack's own way ends the GM's choice; the way it already is writes nothing; Undo in the log puts it back;
//   * in a split party it is the place of the group shown;
//   * with no expedition under way, no place yet, or the way not read, the tap says why.
// And the day's budget where the GM chose Dungeon: the weather does not count (`travelAsExplored`).
import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { runCommand } from '../core/commands.ts';
import { forgetPackPlaces, setPlace } from '../modules/expedition/placePlay.ts';
import type { WayOfExploring } from '../modules/expedition/wayOfExploring.ts';
import { createFakeDb, type FakeWorld } from '../testing/fakeDb.ts';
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

const registry = createAppRegistry();
let world: FakeWorld;
beforeEach(() => {
  world = createFakeDb();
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

/** The table, its setting stepped by turns, and two places the pack marks: a Dungeon and a Waterborne one. */
function table(split = false): StepTable {
  const t = stepTable(world, { split });
  world.tables.packs.push({ id: 'pack-fen', owner_user_id: t.gm, campaign_id: null, name: 'Fen Rules', version: '1', kind: 'adventure', format_version: 4, source: '', notes: '', updated_at: '2026-10-18T12:00:00Z', extra_meta: {} });
  world.tables.campaign_packs.push({ id: 'link-fen', campaign_id: t.campaign, pack_id: 'pack-fen', pack_name: 'Fen Rules', option_choices: {}, overrides: {}, priority: 1 });
  const entry = (kind: string, data: { id: string; name: string } & Record<string, unknown>) => world.tables.library_entries.push({ id: `entry-${data.id}`, pack_id: 'pack-fen', kind, pack_entry_id: data.id, name: data.name, data });
  entry('rulesSet', {
    id: 'fen-rules',
    name: 'Fen rules',
    exploration: { modes: [{ id: 'delve', name: 'Delving', forArea: 'dungeon', step: { value: 1, unit: 'turn' }, procedure: [], checks: [], movement: { kind: 'perStep', formula: 'speed', unit: 'ft' } }] },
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
const turnTiles = () => screen.queryByRole('group', { name: 'This turn' });

describe('the Exploration row (#1680)', () => {
  // Purpose (scn-12; 97-G46, 97-G47): the row stands where the pack marks the way; its pop-up has the three ways, the
  // pack's chosen; one tap on another sets it, closes the pop-up and says nothing else, and the dungeon's tiles leave the
  // page. The pack's own way then ends the choice, and the tiles are back.
  it('sets another way than the pack’s in one tap, and the pack’s own way ends it', async () => {
    const t = table();
    await setOut(t, { 1: 'hall' });
    const user = await openScene();
    await waitFor(() => expect(turnTiles()).not.toBeNull());
    // The way as it is stands beside the row, the menu's last.
    const last = await row(user);
    expect(last.textContent).toMatch(/^Exploration\s*Dungeon$/);
    expect(last.parentElement!.lastElementChild).toBe(last);
    await user.keyboard('{Escape}');
    let ways = await waysAt(user, 'Dungeon');
    expect(within(ways.getByRole('group', { name: 'Way of exploring' })).getAllByRole('button').map((b) => b.textContent)).toEqual(['Dungeon', 'Wilderness', 'Waterborne']);
    await user.click(ways.getByRole('button', { name: 'Wilderness' }));
    expect(screen.queryByRole('dialog')).toBeNull();
    await waitFor(() => expect(turnTiles()).toBeNull());
    expect(choices()).toEqual(['wilderness']);
    expect(document.querySelector('.toast')).toBeNull();

    ways = await waysAt(user, 'Wilderness');
    await user.click(ways.getByRole('button', { name: 'Dungeon' }));
    await waitFor(() => expect(turnTiles()).not.toBeNull());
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

  // Purpose (92-7): with no toast, the log's line has the Undo, and the page follows it back.
  it('is undone from the log', async () => {
    const t = table();
    await setOut(t, { 1: 'hall' });
    const user = await openScene();
    await user.click((await waysAt(user, 'Dungeon')).getByRole('button', { name: 'Waterborne' }));
    await waitFor(() => expect(turnTiles()).toBeNull());
    await user.click(screen.getByRole('button', { name: 'Menu' }));
    await user.click(await screen.findByRole('button', { name: 'Log' }));
    const log = within(await screen.findByRole('dialog', { name: 'Log' }));
    await user.click(await log.findByRole('button', { name: /^You set the way of exploring .*Waterborne/ }));
    await user.click(await log.findByRole('button', { name: /^Undo: You set the way of exploring/ }));
    await waitFor(() => expect(turnTiles()).not.toBeNull());
  });

  // Purpose (SB2, "A split party shows one group"): the way is the shown group's place's; the other group's stays.
  it('is the shown group’s in a split party', async () => {
    const t = table(true);
    await setOut(t, { 1: 'hall', 2: 'marsh' });
    const user = await openScene();
    await user.click(await screen.findByRole('button', { name: /^Group 2/ }));
    const ways = await waysAt(user, 'Waterborne', 'Exploration, Group 2');
    await user.click(ways.getByRole('button', { name: 'Wilderness' }));
    await waysAt(user, 'Wilderness', 'Exploration, Group 2');
    await user.click(screen.getByRole('button', { name: /^Close/ }));
    await user.click(screen.getByRole('button', { name: /^Group 1/ }));
    await waysAt(user, 'Dungeon', 'Exploration, Group 1');
    expect(choices()).toEqual(['wilderness']);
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
