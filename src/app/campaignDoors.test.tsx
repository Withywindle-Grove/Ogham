// @vitest-environment jsdom
// Every dungeon's doors sent, and its held pictures made, by the GM's device wherever it is in the campaign (#1961;
// SB21; hard rule 5), on the stand-in database. Every map and place is invented ("The Gull Tower", "The Eel Mill").
// jsdom has no canvas: the painter (`makePlayersCopy`) is the test's. In plain words:
//   * opening the campaign sends the doors of every level with a map file, in every dungeon, with no visit to any;
//   * a second open sends nothing and reads little; a pack update sends them all again;
//   * a dungeon that did not go does not stop the others, goes at a later try, and the screen says no word of it;
//   * each held picture is made, one at a time; not that of the dungeon open on this device;
//   * the GM's campaign has it from the picker on; a player's device sends nothing.
import { act, cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { runCommand, type Command, type CurrentUser } from '../core/commands.ts';
import { FILES_BUCKET, forgetFileLinks } from '../core/files.ts';
import { SEND_MOST_MS } from '../modules/expedition/levelDoors.ts';
import type * as PlayersMap from '../modules/expedition/playersMap.ts';
import { attachPack } from '../modules/library/campaignPacks.ts';
import { importPack, updatePack } from '../modules/library/library.ts';
import { createFakeDb, type FakeWorld } from '../testing/fakeDb.ts';
import { CISTERN_WAY, PLACES, STAIR, towerPack, TUNNEL, type Entry } from '../testing/scenarios/gullTower.ts';
import { Root } from './App.tsx';
import { CampaignDoors } from './CampaignDoors.tsx';
import { CampaignLog } from './campaignLog.tsx';
import { forgetCampaignSetting } from './campaignSetting.ts';
import { createAppRegistry } from './commandRegistry.ts';
import { forgetCopies, lastSendsOf, openOnScreen, TURN_MOST_MS } from './copySends.ts';
import { HELD_RETRY_MS } from './HeldPictures.tsx';

vi.mock('./services.ts', async () => {
  const { createAppRegistry } = await import('./commandRegistry.ts');
  return { db: null, missingSettings: [], registry: createAppRegistry() };
});
const painter = vi.hoisted((): { paint: (unfound: number[], grid: string) => Promise<Blob | null> } => ({ paint: () => Promise.resolve(null) }));
vi.mock('../modules/expedition/playersMap.ts', async (original) => ({
  ...(await original<typeof PlayersMap>()),
  makePlayersCopy: (_picture: Blob, grid: { id: string }, _cleared: unknown, _fill: string, unfound: ReadonlySet<number>) => painter.paint([...unfound], grid.id),
}));

const registry = createAppRegistry();
let world: FakeWorld;
let made: number[][];
let now: number;
let most: number;

beforeEach(() => {
  world = createFakeDb();
  [made, now, most] = [[], 0, 0];
  painter.paint = async (unfound) => {
    made.push(unfound);
    now += 1;
    most = Math.max(most, now);
    await new Promise((done) => setTimeout(done, 20));
    now -= 1;
    return new Blob(['a new copy'], { type: 'image/png' });
  };
  forgetCampaignSetting();
  forgetFileLinks();
  forgetCopies();
  sessionStorage.clear();
  document.documentElement.style.setProperty('--fog', '#3b332b');
  vi.stubGlobal('fetch', async () => new Response('the map'));
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  document.documentElement.style.removeProperty('--fog');
});

const MILL: Entry[] = [
  { id: 'em', name: 'The Eel Mill', type: 'area' },
  { id: 'em-floor', name: 'Grinding floor', type: 'floor', parentId: 'em', vtt: { file: 'maps/eel-mill.uvtt' } },
];
const MILL_WAY: Entry = { id: 'em-way', from: 'em-floor', to: 'em-floor', type: 'secret', hidden: true, door: { x: 6, y: 0.5 }, travel: { value: 1, unit: 'turn' } };
const LEVELS = ['em-floor', 'gt-cellar', 'gt-ground'];
const DOORS = [3, 6].map((x) => ({ line: [[x, 0], [x, 1]], squares: [[x - 1, 0], [x, 0]], closed: true }));
const gulls = (version: string, tunnel: Entry = TUNNEL, more: Entry[] = []) => towerPack([CISTERN_WAY, STAIR, tunnel, MILL_WAY], [...PLACES, ...MILL, ...more], version);
/** The mill as a pack of its own. */
const millPack = () => {
  const pack = towerPack([MILL_WAY], MILL);
  return { ...pack, meta: { ...pack.meta, id: 'eel-mill', name: 'The Eel Mill' } };
};
/** More dungeons of the same pack, each of one level. */
const weirs = (count: number): Entry[] =>
  Array.from({ length: count }, (_, i): Entry[] => [
    { id: `weir-${i}`, name: `Weir ${i}`, type: 'area' },
    { id: `weir-${i}-floor`, name: 'Sluice floor', type: 'floor', parentId: `weir-${i}`, vtt: { file: `maps/weir-${i}.uvtt` } },
  ]).flat();

/** Two dungeons of one pack, three levels with a map file, each with a hidden way; the party on none of them. `more`: as
 *  many dungeons more, of one level each; `millApart`: the mill is a second pack's. */
async function table({ more = 0, millApart = false } = {}) {
  const gm = world.addPerson('priya@gull.example', 'Priya');
  const player = world.addPerson('wenna@gull.example', 'Wenna');
  const campaign = world.addCampaign('The Gull Coast', gm);
  world.addMember(campaign, player, 'player');
  world.signInAs(gm);
  const user: CurrentUser = { id: gm, roles: { [campaign]: 'gm' } };
  const run = async <I, T, O>(command: Command<I, T, O>, input: I): Promise<O> => {
    const done = await runCommand(registry, world.db, user, command, input);
    if (!done.ok) throw new Error(done.message);
    return done.value;
  };
  const packId = await run(importPack, { pack: gulls('1.0.0', TUNNEL, weirs(more)) });
  await run(attachPack, { campaignId: campaign, packId });
  const millId = millApart ? await run(importPack, { pack: millPack() }) : packId;
  if (millApart) await run(attachPack, { campaignId: campaign, packId: millId });
  for (const id of [...LEVELS, ...Array.from({ length: more }, (_, i) => `weir-${i}-floor`)]) {
    world.tables.places.push({ id: `place-${id}`, campaign_id: campaign, name: id, pack_id: id === 'em-floor' ? millId : packId, pack_entry_id: id, undone: false, version: 1, created_at: '2026-12-17T10:00:00.000Z' });
    world.tables.level_grids.push({ id: `grid-${id}`, campaign_id: campaign, place_id: `place-${id}`, asset_id: 'asset-map', width: 9, height: 2, feet: 5, pixels: 70, walls: [], doors: DOORS, view_asset_id: null, replaced: false, undone: false, version: 1 });
  }
  world.tables.assets.push({ id: 'asset-map', campaign_id: campaign, kind: 'map', name: 'A level', visibility: 'gm' });
  await world.db.storage.from(FILES_BUCKET).upload(`${campaign}/asset-map`, new Blob(['the map']));
  const update = () => run(updatePack, { packId, ownerUserId: gm, pack: gulls('1.1.0', { ...TUNNEL, type: 'stairs' }) });
  return { gm, player, campaign, user, packId, update };
}
type Table = Awaited<ReturnType<typeof table>>;

/** The party's own copy of each level's map, held back by the database. */
function heldCopies(t: Table) {
  for (const id of LEVELS) {
    world.tables.assets.push({ id: `copy-${id}`, campaign_id: t.campaign, kind: 'mapView', name: 'The players’ map', visibility: 'gm' });
    world.tables.level_grid_views.push({ id: `view-${id}`, campaign_id: t.campaign, grid_id: `grid-${id}`, group_number: 1, asset_id: `copy-${id}`, undone: false, version: 1 });
    world.tables.grid_moves.push({ id: `move-${id}`, campaign_id: t.campaign, group_number: 1, grid_id: `grid-${id}`, kind: 'place', path: [[1, 0]], at_col: 1, at_row: 0, feet: 0, clock_seconds: 0, explored: [[1, 0]], undone: false, version: 1, created_at: '2026-12-17T10:00:00.000Z' });
  }
}

/** Every call of a database function since this, by name. `ends`: a grid whose doors are refused, and the others' in the
 *  same request go; or one whose whole request never answers, and fails once the device ends it. `most`: the levels a
 *  request has time for, by their grids' ids in order; the rest are given back. */
function calls(ends: (grid: string) => 'fails' | 'hangs' | null = () => null, most = Infinity): { of: (name: string) => string[] } {
  const seen: string[] = [];
  const rpc = world.db.rpc.bind(world.db);
  vi.spyOn(world.db, 'rpc').mockImplementation(((name: string, args: Record<string, unknown>) => {
    seen.push(name);
    if (name !== 'send_doors_of_levels') return rpc(name as never, args as never);
    const levels = (args.levels as { grid: string }[]).toSorted((a, b) => (a.grid < b.grid ? -1 : 1));
    if (levels.some((l) => ends(l.grid) === 'hangs')) {
      return { abortSignal: (signal: AbortSignal) => new Promise((done) => signal.addEventListener('abort', () => done({ data: null, error: { message: 'AbortError' } }))) };
    }
    const back = levels.filter((l, i) => ends(l.grid) === 'fails' || i >= most);
    const send = async () => {
      const { data, error } = await rpc(name as never, { levels: levels.filter((l) => !back.includes(l)) } as never);
      return { data: [...back.map((l) => l.grid), ...((data ?? []) as string[])], error };
    };
    return { abortSignal: send };
  }) as never);
  return { of: (name) => seen.filter((n) => n === name) };
}

/** Every request to the database since this: the table read or written, or the function called. */
function requests(): string[] {
  const seen: string[] = [];
  const [from, rpc] = [world.db.from.bind(world.db), world.db.rpc.bind(world.db)];
  vi.spyOn(world.db, 'from').mockImplementation(((name: string) => (seen.push(name), from(name as never))) as never);
  vi.spyOn(world.db, 'rpc').mockImplementation(((name: string, args: never) => (seen.push(name), rpc(name as never, args))) as never);
  return seen;
}

const open = (t: Table) =>
  render(
    <CampaignLog db={world.db} user={t.user} campaignId={t.campaign}>
      <CampaignDoors db={world.db} user={t.user} campaignId={t.campaign} />
    </CampaignLog>,
  );
const settle = () => act(() => new Promise((done) => setTimeout(done, 300)));
const shapeNow = async (t: Table) => (await world.db.rpc('door_shape', { campaign: t.campaign, pack: t.packId })).data;
/** The levels whose doors the database holds, worked out from the pack as it is now. */
const sentNow = async (t: Table) => {
  const shape = await shapeNow(t);
  return world.tables.level_door_ties.filter((k) => k.shape === shape).map((k) => String(k.grid_id).replace('grid-', '')).sort();
};
const shownCopies = () => LEVELS.filter((id) => world.tables.assets.some((a) => a.visibility === 'users' && a.id === world.tables.level_grid_views.find((v) => v.id === `view-${id}`)!.asset_id));

describe('the doors of every dungeon (#1961)', () => {
  it('sends them when the campaign opens, with the party in none of the dungeons', async () => {
    // Purpose (hard rule 5): a level the party left, whose doors no device sent since the pack changed, tells players
    // that it hides something. No visit may be needed to end that.
    const t = await table();
    open(t);
    await waitFor(async () => expect(await sentNow(t)).toEqual(LEVELS));
  });

  it('sends nothing on a second open, and does not read the pack', async () => {
    // Purpose: the GM opens the campaign many times a session: only what is owed costs anything.
    const t = await table();
    open(t);
    await waitFor(async () => expect(await sentNow(t)).toEqual(LEVELS));
    await settle();
    cleanup();
    const seen = calls();
    const from = vi.spyOn(world.db, 'from');
    open(t);
    await settle();
    expect(seen.of('door_levels')).toHaveLength(1);
    expect([...seen.of('send_doors_of_levels'), ...seen.of('door_shape')]).toEqual([]);
    expect(from.mock.calls.map(([name]) => name).filter((name) => name === 'library_entries')).toEqual([]);
  });

  it('sends them all again after a pack update, with no visit', async () => {
    // Purpose (hard rule 5): the update makes every level's doors read as not sent; the open campaign sends them at once.
    const t = await table();
    open(t);
    await waitFor(async () => expect(await sentNow(t)).toEqual(LEVELS));
    await settle();
    await act(async () => void (await t.update()));
    expect(await sentNow(t)).toEqual([]);
    // The stand-in writes no log line of an update; the database's is on the campaign's pack, as this one is.
    await act(async () => void (await world.db.from('campaign_packs').update({ priority: 2 }).eq('campaign_id', t.campaign).select('id')));
    await waitFor(async () => expect(await sentNow(t)).toEqual(LEVELS), { timeout: 4000 });
  });

  it('asks the database few times, however many dungeons a pack has', async () => {
    // Purpose (#2105): on weak wifi each request is a wait. Before, ten levels in ten dungeons took 43.
    const t = await table({ more: 7 });
    const first = requests();
    open(t);
    await waitFor(async () => expect(world.tables.level_door_ties).toHaveLength(10));
    await settle();
    // Which are owed; the pack's shape, places and ways, with what it keeps of both for the GM, the ways as players may read
    // them, the shown ways and the pack's format; the levels' places and grids; the send; which pictures and which drawings are held (#1865).
    expect(first.filter((name) => name === 'send_doors_of_levels')).toHaveLength(1);
    expect(first).toHaveLength(14);
    cleanup();
    vi.restoreAllMocks();
    const later = requests();
    open(t);
    await settle();
    expect(later).toEqual(['door_levels', 'assets', 'level_drawings']);
  });

  it('sends more levels than one request takes in several', async () => {
    // Purpose: the database refuses a request of more than 50 levels, and a campaign's packs may hold more.
    const t = await table({ more: 49 });
    const seen = requests();
    open(t);
    await waitFor(() => expect(world.tables.level_door_ties).toHaveLength(52), { timeout: 5000 });
    expect(seen.filter((name) => name === 'send_doors_of_levels')).toHaveLength(2);
  });

  it('sends the doors of another pack when a request gives no answer, and the rest at the next try', async () => {
    // Purpose (hard rule 5): a request that hangs on weak wifi must not keep every later dungeon's doors back.
    const t = await table({ millApart: true });
    vi.useFakeTimers({ shouldAdvanceTime: true });
    let lost = true;
    calls((grid) => (lost && grid === 'grid-em-floor' ? 'hangs' : null));
    const sent = () => world.tables.level_door_ties.map((k) => k.grid_id).sort();
    open(t);
    await settle();
    expect(sent()).toEqual([]);
    await act(() => vi.advanceTimersByTimeAsync(SEND_MOST_MS));
    await waitFor(() => expect(sent()).toEqual(['grid-gt-cellar', 'grid-gt-ground']));
    lost = false;
    await act(() => vi.advanceTimersByTimeAsync(HELD_RETRY_MS));
    await waitFor(() => expect(sent()).toEqual(['grid-em-floor', 'grid-gt-cellar', 'grid-gt-ground']));
  });

  it('sends every level at once, one request after another, when each request has time for one', async () => {
    // Purpose (hard rule 5): the database stops a request after four seconds and gives back the levels it did not reach.
    // Nothing failed: the rest may not wait for a later try.
    const t = await table();
    const seen = calls(undefined, 1);
    open(t);
    await waitFor(async () => expect(await sentNow(t)).toEqual(LEVELS));
    expect(seen.of('door_levels')).toHaveLength(1);
    expect(seen.of('send_doors_of_levels')).toHaveLength(3);
  });

  it('sends one level a request at once after a whole request was lost, so that a bad level holds back only itself', async () => {
    // Purpose (hard rule 5): a request that the database ends keeps none of its levels. Sent the same way again, it would
    // end the same way at every try; and the good levels may not wait for a try that is minutes away.
    const t = await table();
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const seen = calls((grid) => (grid === 'grid-em-floor' ? 'hangs' : null));
    const sent = () => world.tables.level_door_ties.map((k) => k.grid_id).sort();
    open(t);
    await settle();
    expect(sent()).toEqual([]);
    // The request of all three ends, then that of the mill alone.
    await act(() => vi.advanceTimersByTimeAsync(SEND_MOST_MS));
    await settle();
    await act(() => vi.advanceTimersByTimeAsync(SEND_MOST_MS));
    await waitFor(() => expect(sent()).toEqual(['grid-gt-cellar', 'grid-gt-ground']));
    expect(seen.of('door_levels')).toHaveLength(1);
  });

  it('sends another pack’s doors before the levels of a lost request go one at a time', async () => {
    // Purpose (hard rule 5): each bad level takes 20 seconds, and another pack has no part in it.
    const t = await table({ millApart: true });
    vi.useFakeTimers({ shouldAdvanceTime: true });
    // The mill's pack comes after the tower's: they go in the order of their grids.
    world.tables.level_grids.find((g) => g.id === 'grid-em-floor')!.id = 'grid-late-mill';
    calls((grid) => (grid === 'grid-late-mill' ? null : 'hangs'));
    const sent = () => world.tables.level_door_ties.map((k) => k.grid_id);
    open(t);
    await settle();
    expect(sent()).toEqual([]);
    await act(() => vi.advanceTimersByTimeAsync(SEND_MOST_MS));
    await waitFor(() => expect(sent()).toEqual(['grid-late-mill']));
  });

  it('asks once for levels that are all refused, and tries them again after 30 seconds', async () => {
    // Purpose: a refusal is an answer: sent again one by one, fifty refused levels would be fifty requests more.
    const t = await table();
    vi.useFakeTimers({ shouldAdvanceTime: true });
    let lost = true;
    const seen = calls(() => (lost ? 'fails' : null));
    open(t);
    await settle();
    expect(seen.of('send_doors_of_levels')).toHaveLength(1);
    lost = false;
    await act(() => vi.advanceTimersByTimeAsync(HELD_RETRY_MS));
    await waitFor(async () => expect(await sentNow(t)).toEqual(LEVELS));
  });

  it('waits the shortest again after a try that sent some, however often it failed before', async () => {
    // Purpose (hard rule 5): on weak wifi each failure in a row doubles the wait; a try that got further is no such failure.
    const t = await table();
    vi.useFakeTimers({ shouldAdvanceTime: true });
    let bad = new Set(LEVELS);
    calls((grid) => (bad.has(grid.replace('grid-', '')) ? 'fails' : null));
    open(t);
    await settle();
    // Tries at 30 and 90 seconds fail whole; the one at 210 sends the mill alone.
    await act(() => vi.advanceTimersByTimeAsync(HELD_RETRY_MS));
    await settle();
    await act(() => vi.advanceTimersByTimeAsync(HELD_RETRY_MS * 2));
    await settle();
    bad = new Set(['gt-cellar', 'gt-ground']);
    await act(() => vi.advanceTimersByTimeAsync(HELD_RETRY_MS * 4));
    await waitFor(async () => expect(await sentNow(t)).toEqual(['em-floor']));
    await settle();
    bad = new Set();
    await act(() => vi.advanceTimersByTimeAsync(HELD_RETRY_MS));
    await waitFor(async () => expect(await sentNow(t)).toEqual(LEVELS));
  });

  it('sends at a later try only the levels that the database does not hold', async () => {
    // Purpose (hard rule 5): the database has four seconds a request. The levels it holds already may not use them up.
    const t = await table();
    vi.useFakeTimers({ shouldAdvanceTime: true });
    let lost = true;
    calls((grid) => (lost && grid === 'grid-gt-ground' ? 'fails' : null));
    open(t);
    await waitFor(async () => expect(await sentNow(t)).toEqual(['em-floor', 'gt-cellar']));
    await settle();
    lost = false;
    const rpc = vi.mocked(world.db.rpc);
    rpc.mockClear();
    await act(() => vi.advanceTimersByTimeAsync(HELD_RETRY_MS));
    await waitFor(async () => expect(await sentNow(t)).toEqual(LEVELS));
    const asked = rpc.mock.calls.filter(([name]) => name === 'send_doors_of_levels').map(([, args]) => (args as unknown as { levels: { grid: string }[] }).levels.map((l) => l.grid));
    expect(asked).toEqual([['grid-gt-ground']]);
  });

  it('tries the doors again after 30 seconds, though pictures failed too', async () => {
    // Purpose (hard rule 5): each failure after another waits longer; one of a picture must not put off the doors.
    const t = await table();
    heldCopies(t);
    vi.useFakeTimers({ shouldAdvanceTime: true });
    let lost = true;
    calls((grid) => (lost && grid === 'grid-em-floor' ? 'fails' : null));
    let tried = 0;
    painter.paint = async () => {
      tried += 1;
      return null;
    };
    open(t);
    await waitFor(() => expect(tried).toBeGreaterThan(0), { timeout: 5000 });
    await settle();
    lost = false;
    await act(() => vi.advanceTimersByTimeAsync(HELD_RETRY_MS));
    await waitFor(async () => expect(await sentNow(t)).toEqual(LEVELS));
  });

  it('tries again after 30 seconds what fails after a pack update, however long it failed before', async () => {
    // Purpose (hard rule 5): after a long time offline the next try is many minutes away; the update is a new matter.
    const t = await table();
    vi.useFakeTimers({ shouldAdvanceTime: true });
    let lost = true;
    calls((grid) => (lost && grid === 'grid-em-floor' ? 'fails' : null));
    open(t);
    await waitFor(async () => expect(await sentNow(t)).toEqual(['gt-cellar', 'gt-ground']));
    // Tries at 30, 90, 210 and 450 seconds: after eight minutes the next is seven and a half more away.
    for (let half = 0; half < 16; half += 1) await act(() => vi.advanceTimersByTimeAsync(HELD_RETRY_MS));
    await act(async () => void (await t.update()));
    await act(async () => void (await world.db.from('campaign_packs').update({ priority: 2 }).eq('campaign_id', t.campaign).select('id')));
    await waitFor(async () => expect(await sentNow(t)).toEqual(['gt-cellar', 'gt-ground']), { timeout: 4000 });
    await settle();
    lost = false;
    await act(() => vi.advanceTimersByTimeAsync(HELD_RETRY_MS));
    await waitFor(async () => expect(await sentNow(t)).toEqual(LEVELS));
  });

  it('reads nothing again for a change that is not of the doors, as setting out', async () => {
    // Purpose: the campaign's time moves all evening (Next turn writes in none of the tables the doors come from), and
    // its requests are counted; the doors may add none.
    const t = await table();
    open(t);
    await waitFor(async () => expect(await sentNow(t)).toEqual(LEVELS));
    await settle();
    const from = vi.spyOn(world.db, 'from');
    await act(async () => void (await world.db.rpc('start_expedition', { campaign: t.campaign, mode_id: 'delve' })));
    await settle();
    expect(world.tables.expeditions).toHaveLength(1);
    expect(from.mock.calls.map(([name]) => name).filter((name) => name === 'level_grids')).toEqual([]);
  });

  it('sends the others when one does not go, tries that one again, and says no word of it', async () => {
    // Purpose (hard rule 5): one lost request must not keep the rest back; words about it would name a level.
    const t = await table();
    vi.useFakeTimers({ shouldAdvanceTime: true });
    let lost = true;
    calls((grid) => (lost && grid === 'grid-em-floor' ? 'fails' : null));
    const { container } = open(t);
    await waitFor(async () => expect(await sentNow(t)).toEqual(['gt-cellar', 'gt-ground']));
    await settle();
    expect(container.textContent).toBe('');
    lost = false;
    await act(() => vi.advanceTimersByTimeAsync(HELD_RETRY_MS));
    await waitFor(async () => expect(await sentNow(t)).toEqual(LEVELS));
  });
});

describe('the held pictures of every dungeon (#1961)', () => {
  it('makes each, one at a time, without the doors players have not found', async () => {
    // Purpose: the players' card of a level the party left says the picture is on its way; no visit may be needed. One
    // at a time: each fetches a whole map.
    const t = await table();
    heldCopies(t);
    open(t);
    await waitFor(() => expect(shownCopies()).toEqual(LEVELS), { timeout: 5000 });
    await settle();
    expect(made).toHaveLength(3);
    expect(most).toBe(1);
    // The mill's and the ground floor's secret door (door 1) is painted over; the cellar's way has no door on its map.
    expect(made.filter((unfound) => unfound.includes(1)).length).toBeGreaterThanOrEqual(2);
  });

  it('leaves the pictures of the dungeon open on this device to its own page, and makes them once it closes', async () => {
    // Purpose: two makers of one picture would each send it.
    const t = await table();
    heldCopies(t);
    const closed = openOnScreen(['grid-gt-ground', 'grid-gt-cellar']);
    open(t);
    await waitFor(() => expect(shownCopies()).toEqual(['em-floor']), { timeout: 5000 });
    await settle();
    expect(shownCopies()).toEqual(['em-floor']);
    act(closed);
    await waitFor(() => expect(shownCopies()).toEqual(LEVELS), { timeout: 5000 });
  });

  it('makes the others when one can’t be made, and that one later', async () => {
    // Purpose: one map that does not load must not leave every other dungeon's card waiting. The mill's is asked for
    // first: its place was made first.
    const t = await table();
    heldCopies(t);
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const paint = painter.paint;
    let nth = 0;
    painter.paint = (unfound, grid) => (++nth > 1 ? paint(unfound, grid) : Promise.resolve(null));
    open(t);
    await waitFor(() => expect(shownCopies()).toEqual(['gt-cellar', 'gt-ground']), { timeout: 5000 });
    await act(() => vi.advanceTimersByTimeAsync(HELD_RETRY_MS));
    await waitFor(() => expect(shownCopies()).toEqual(LEVELS), { timeout: 5000 });
  });

  it('makes the others when one never ends, however often it is tried', async () => {
    // Purpose: as above, for a request with no answer at all. Five minutes are the limit for three pictures; then the
    // next waits twice for the turn of the one that hangs, and that one's next try must not take its turn away.
    const t = await table();
    heldCopies(t);
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const paint = painter.paint;
    let mills = 0;
    painter.paint = (unfound, grid) => (grid !== 'grid-em-floor' ? paint(unfound, grid) : new Promise(() => void (mills += 1)));
    open(t);
    await waitFor(() => expect(mills).toBe(1), { timeout: 5000 });
    // Half a minute at a time: the screen changes only at the end of each.
    for (let half = 0; half < 20; half += 1) await act(() => vi.advanceTimersByTimeAsync(TURN_MOST_MS / 2));
    expect(shownCopies()).toEqual(['gt-cellar', 'gt-ground']);
    expect(mills).toBeGreaterThan(1);
  });

  it('makes one that failed once, beside one that never ends, while the campaign changes', async () => {
    // Purpose: of two that failed, the one that failed longest ago goes first. In the database's order the mill, which
    // hangs, would take the turn back at each change, and the tower would never be made.
    const t = await table();
    heldCopies(t);
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const paint = painter.paint;
    const asked = { mill: 0, tower: 0 };
    painter.paint = (unfound, grid) => {
      if (grid === 'grid-em-floor') return new Promise(() => void (asked.mill += 1));
      asked.tower += 1;
      return asked.tower <= 2 ? Promise.resolve(null) : paint(unfound, grid);
    };
    open(t);
    await waitFor(() => expect(asked.mill).toBe(1), { timeout: 5000 });
    for (let minute = 1; minute <= 20; minute += 1) {
      await act(() => vi.advanceTimersByTimeAsync(TURN_MOST_MS));
      // A change the doors come from, or a return to the app, each minute.
      await act(async () => void (await world.db.from('campaign_packs').update({ priority: minute + 1 }).eq('campaign_id', t.campaign).select('id')));
    }
    expect(asked.mill).toBeGreaterThan(1);
    expect(shownCopies()).toEqual(['gt-cellar', 'gt-ground']);
  });

  it('does not read for ever where a send of this device hangs', async () => {
    // Purpose: the big map's send may never answer; the dungeon it closed on has nothing held, and its whole pack must
    // not be read again and again.
    const t = await table();
    heldCopies(t);
    const closed = openOnScreen(['grid-gt-ground', 'grid-gt-cellar']);
    open(t);
    await waitFor(() => expect(shownCopies()).toEqual(['em-floor']), { timeout: 5000 });
    await settle();
    for (const id of ['gt-ground', 'gt-cellar']) world.tables.assets.find((a) => a.id === `copy-${id}`)!.visibility = 'users';
    lastSendsOf(t.campaign).set('grid-gt-ground:1', { cleared: [[1, 0]], unfound: new Set([1]), ended: Infinity, owed: false, byMap: true });
    const seen = calls();
    act(closed);
    await settle();
    await settle();
    // One read of the dungeon for each of its two levels at most.
    expect(seen.of('door_shape').length).toBeLessThanOrEqual(2);
  });
});

describe('whose device sends them', () => {
  it('the GM’s, once the campaign is opened from the picker', async () => {
    const t = await table();
    render(<Root db={world.db} />);
    await userEvent.click(await screen.findByRole('button', { name: /The Gull Coast/ }));
    await waitFor(async () => expect(await sentNow(t)).toEqual(LEVELS), { timeout: 5000 });
  });

  it('never a player’s', async () => {
    // Purpose (hard rule 5): the database refuses a player's; their device must not ask at all.
    const t = await table();
    world.addCharacter(t.campaign, 'Wren of the Lantern Wardens', { ownerId: t.player, approval: 'approved' });
    world.signInAs(t.player);
    const seen = calls();
    render(<Root db={world.db} />);
    await userEvent.click(await screen.findByRole('button', { name: /The Gull Coast/ }));
    await settle();
    await settle();
    expect(['door_levels', 'door_shape', 'send_doors_of_levels', 'send_door_ties'].flatMap(seen.of)).toEqual([]);
    expect(world.tables.level_door_ties).toEqual([]);
  });
});
